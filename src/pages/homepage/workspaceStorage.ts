import type { StartSessionResponse } from '../../api/contracts'
import { usesMockApi } from '../../api/client'

const SESSION_KEY = usesMockApi ? 'ask-pdf.session.v1' : 'ask-pdf.live-session.v1'
const DATABASE_NAME = 'ask-pdf-workspace'
const UPLOADS_STORE = 'uploads'
const SESSION_INDEX = 'bySession'
const EXPIRY_INDEX = 'byExpiry'

type StoredUpload = {
  sessionToken: string
  documentId: string
  file: File
  expiresAt: number
  savedAt: number
}

export function readSavedSession(): StartSessionResponse | null {
  const raw = sessionStorage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    const session: Partial<StartSessionResponse> | null = JSON.parse(raw)
    if (typeof session?.sessionToken === 'string' && session.sessionToken &&
        typeof session.expiresAt === 'string' && Date.parse(session.expiresAt) > Date.now()) {
      return { sessionToken: session.sessionToken, expiresAt: session.expiresAt }
    }
  } catch {
    // An invalid storage entry is treated as an ended session.
  }
  sessionStorage.removeItem(SESSION_KEY)
  return null
}

export function saveSession(session: StartSessionResponse) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSavedSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(UPLOADS_STORE, {
        keyPath: ['sessionToken', 'documentId'],
      })
      store.createIndex(SESSION_INDEX, 'sessionToken')
      store.createIndex(EXPIRY_INDEX, 'expiresAt')
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('The workspace database is busy.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
  })
}

async function runUploadTransaction<T>(run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(UPLOADS_STORE, 'readwrite')
      transaction.onabort = () => reject(transaction.error)
      const request = run(transaction.objectStore(UPLOADS_STORE))
      transaction.oncomplete = () => resolve(request.result)
    })
  } finally {
    database.close()
  }
}

export async function readStoredUploads(sessionToken?: string): Promise<StoredUpload[]> {
  const uploads = await runUploadTransaction((store) => {
    const expired = store.index(EXPIRY_INDEX).openKeyCursor(IDBKeyRange.upperBound(Date.now()))
    expired.onsuccess = () => {
      const cursor = expired.result
      if (!cursor) return
      store.delete(cursor.primaryKey)
      cursor.continue()
    }
    return store.index(SESSION_INDEX).getAll(sessionToken ?? '')
  }) as StoredUpload[]
  return uploads.sort((first, second) => first.savedAt - second.savedAt)
}

export async function saveStoredUpload(session: StartSessionResponse, documentId: string, file: File) {
  const upload: StoredUpload = {
    sessionToken: session.sessionToken,
    documentId,
    file,
    expiresAt: Date.parse(session.expiresAt),
    savedAt: Date.now(),
  }
  await runUploadTransaction((store) => store.put(upload))
}
