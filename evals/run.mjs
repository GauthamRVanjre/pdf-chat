import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const target = process.env.VITE_SUPABASE_URL
const apiKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
assert(target && apiKey?.startsWith('sb_publishable_'),
  'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for the environment you want to evaluate.')
const backend = new URL(target).origin
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { case: { type: 'string', multiple: true, default: [] } },
})
assert(positionals.length <= 1, 'Pass at most one output path.')
const output = positionals[0] ?? fileURLToPath(new URL('./results.local', import.meta.url))
const startedAt = new Date().toISOString()
const questionsPerSession = 5
const dataset = (await readFile(new URL('./cases.jsonl', import.meta.url), 'utf8'))
  .trim().split(/\r?\n/).map((line) => JSON.parse(line))
assert(dataset.length && new Set(dataset.map(({ id }) => id)).size === dataset.length,
  'The dataset must contain cases with unique IDs.')
for (const id of values.case) assert(dataset.some((test) => test.id === id), 'Unknown case: ' + id)
const cases = values.case.length ? dataset.filter(({ id }) => values.case.includes(id)) : dataset

const normalize = (text) => text.replace(/\s+/g, ' ').trim()
const pageLabel = ({ filename, pageNumber }) => filename + ' p.' + pageNumber

async function extractPages(filename) {
  assert(filename === basename(filename) && filename.endsWith('.pdf'), 'Invalid fixture filename.')
  const data = new Uint8Array(await readFile(new URL('./fixtures/' + filename, import.meta.url)))
  const standardFontDataUrl = fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url))
    .replaceAll('\\', '/')
  const loading = getDocument({ data, stopAtErrors: true, standardFontDataUrl })
  try {
    const pdf = await loading.promise
    const pages = []
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber)
      const { items } = await page.getTextContent()
      const text = items.flatMap((item) =>
        'str' in item ? [item.str, item.hasEOL ? '\n' : ' '] : []).join('').trim()
      pages.push({ pageNumber, text })
      page.cleanup()
    }
    assert(pages.some(({ text }) => text), filename + ' has no selectable text.')
    return pages
  } finally {
    await loading.destroy()
  }
}

const fixtures = new Map()
for (const filename of new Set(cases.flatMap(({ documents }) => documents))) {
  fixtures.set(filename, await extractPages(filename))
}
for (const test of cases) {
  const outcomes = [test.expected, ...(test.acceptedAlternatives ?? [])]
  for (const { filename, pageNumber, excerpts } of outcomes.flatMap(({ citations }) => citations)) {
    const page = fixtures.get(filename)?.[pageNumber - 1]
    assert(test.documents.includes(filename) && page &&
      excerpts.every((excerpt) => normalize(page.text).includes(normalize(excerpt))),
    test.id + ': labeled evidence is missing from ' + filename + ' p.' + pageNumber)
  }
}

async function post(endpoint, body, sessionToken) {
  const headers = { apikey: apiKey, 'Content-Type': 'application/json' }
  if (sessionToken) headers['X-Session-Token'] = sessionToken
  let response
  try {
    response = await fetch(backend + '/functions/v1/' + endpoint, {
      method: 'POST', headers, body: JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(60_000),
    })
  } catch (error) {
    throw new Error(endpoint + ': ' + error.message +
      (error.cause?.code ? ' (' + error.cause.code + ')' : ''))
  }
  const data = await response.json().catch(() => null)
  const requestId = response.headers.get('X-Request-Id') ?? data?.error?.requestId
  if (!response.ok || !data || typeof data !== 'object') {
    const details = [data?.error?.code, requestId && 'request ' + requestId].filter(Boolean).join(', ')
    throw new Error(endpoint + ': HTTP ' + response.status +
      (details ? ' (' + details + ')' : '') + (data ? '' : ' with no JSON response'))
  }
  return { data, requestId }
}

async function openSession(filenames) {
  const { data } = await post('start-session', {})
  assert(typeof data.sessionToken === 'string' && data.sessionToken, 'start-session returned no session token.')
  const uploads = new Map()
  for (const filename of filenames) {
    const documentId = randomUUID()
    const pages = fixtures.get(filename)
    const { data: upload } = await post('ingest', { kind: 'pdf', filename, documentId, pages }, data.sessionToken)
    assert(upload.documentId === documentId && Number.isInteger(upload.chunkCount) && upload.chunkCount > 0,
      'ingest returned no stored chunks for ' + filename)
    uploads.set(filename, { documentId, pages })
  }
  return { token: data.sessionToken, uploads }
}

function evaluate(test, actual, uploads) {
  const allowed = [test.expected, ...(test.acceptedAlternatives ?? [])]
  const expected = allowed.find(({ status }) => status === actual.status)
  if (!expected) {
    return ['Expected status ' + allowed.map(({ status }) => status).join(' or ') +
      ', received ' + (actual.status ?? '(missing)') + '.']
  }
  const reasons = []
  if (!Array.isArray(actual.citations)) return [...reasons, 'Response is missing its citations array.']
  if (expected.status !== 'answered' && actual.citations.length) {
    reasons.push('Expected zero citations, received ' + actual.citations.length + '.')
  }
  if (actual.status === 'needs_clarification') {
    if (actual.answer !== null || typeof actual.clarification !== 'string' || !actual.clarification.trim()) {
      reasons.push('Expected a nonempty clarification and a null answer.')
    }
  } else if (typeof actual.answer !== 'string' || !actual.answer.trim() || actual.clarification !== null) {
    reasons.push('Expected a nonempty answer and a null clarification.')
  }

  const validCitations = actual.citations.filter((citation) => {
    const uploaded = uploads.get(citation?.filename)
    const text = uploaded?.pages[citation?.pageNumber - 1]?.text
    if (uploaded && citation.documentId === uploaded.documentId && text &&
      typeof citation.excerpt === 'string' && normalize(citation.excerpt) &&
      normalize(text).includes(normalize(citation.excerpt))) return true
    reasons.push('Citation does not match the uploaded document and page text: ' +
      (citation ? pageLabel(citation) : '(missing citation)') + '.')
    return false
  })

  const expectedPages = new Set(expected.citations.map(pageLabel))
  for (const citation of validCitations) {
    if (expected.status === 'answered' && !expectedPages.has(pageLabel(citation))) {
      reasons.push('Unexpected citation to ' + pageLabel(citation) + '.')
    }
  }
  for (const source of expected.citations) {
    const excerpts = validCitations.filter((citation) => pageLabel(citation) === pageLabel(source))
      .map(({ excerpt }) => normalize(excerpt))
    if (!excerpts.length) {
      reasons.push('Missing citation to ' + pageLabel(source) + '.')
    } else if (!source.excerpts.every((evidence) => excerpts.some((excerpt) => excerpt.includes(normalize(evidence))))) {
      reasons.push('Citation to ' + pageLabel(source) + ' does not contain all labeled evidence.')
    }
  }
  return reasons
}

const groups = new Map()
for (const test of cases) {
  // Preserve upload order and keep each session scoped to exactly these documents.
  const key = JSON.stringify(test.documents)
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(test)
}

const results = new Map()
function record(test, outcome, reasons, details = {}) {
  results.set(test.id, { ...test, outcome, reasons, ...details })
  console.log(test.id + ' ' + outcome + (reasons.length ? ' — ' + reasons.join(' ') : ''))
}

for (const tests of groups.values()) {
  for (let start = 0; start < tests.length; start += questionsPerSession) {
    const batch = tests.slice(start, start + questionsPerSession)
    let session
    try {
      session = await openSession(batch[0].documents)
    } catch (error) {
      for (const test of batch) record(test, 'error', [error.message])
      continue
    }
    for (const test of batch) {
      const started = performance.now()
      try {
        const { data, requestId } = await post('user-query', { question: test.question }, session.token)
        const reasons = evaluate(test, data, session.uploads)
        record(test, reasons.length ? 'fail' : 'review', reasons,
          { actual: data, requestId, latencyMs: Math.round(performance.now() - started) })
      } catch (error) {
        record(test, 'error', [error.message], { latencyMs: Math.round(performance.now() - started) })
      }
    }
  }
}

const orderedResults = cases.map(({ id }) => results.get(id))
const summary = { total: cases.length, review: 0, fail: 0, error: 0 }
for (const { outcome } of orderedResults) summary[outcome]++
await writeFile(output, JSON.stringify({ startedAt, backend, summary, results: orderedResults }, null, 2) + '\n')
console.log(JSON.stringify(summary) + ' — ' + output)
if (summary.fail || summary.error) process.exitCode = 1
