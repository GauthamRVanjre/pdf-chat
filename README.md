# Ask PDF

Ask PDF lets you ask questions across uploaded documents and check the answer against its sources. Open a citation to jump to the exact page while keeping the conversation in view. No account is required.

**[Try the live demo](https://pdf-chat-taupe.vercel.app/)**

## Output screenshots

### Document workspace

The built-in reading room guide shows the PDF viewer and question panel side by side.

![Ask PDF workspace with the sample reading room guide on the left and the question panel on the right](docs/screenshots/workspace.png)

### Answer with a page citation

Ask PDF found the $25 weekday day-pass price in a fictional member handbook. Opening the citation took the viewer to physical page 5 of 7 and kept the answer visible.

![Ask PDF showing the $25 answer beside the cited member handbook page, with the viewer on page 5 of 7](docs/screenshots/cited-answer.png)

### When the document lacks an answer

The billing policy explains when to request a refund. When asked how long an approved refund takes to reach a bank account, Ask PDF marked the response **Insufficient evidence**, explained that the policy omits that timing, and returned no citations.

![Ask PDF showing the billing policy beside an Insufficient evidence response about bank refund timing](docs/screenshots/insufficient-evidence.png)

## How it works

1. Upload a text-based PDF, Markdown file, or plain-text file. PDF.js extracts PDF text by physical page in the browser.
2. Supabase Edge Functions split the extracted text into chunks and use Gemini to embed them. Supabase Postgres with pgvector stores the chunks and retrieves relevant passages from the current session.
3. Gemini answers from those passages, asks for clarification, or reports that the documents provide insufficient evidence. A citation opens the source document at the referenced page when page information is available.

On desktop, the viewer and Q&A panes resize with the pointer or keyboard. On mobile, switch between the viewer and Q&A. Scanned PDFs need a text layer before upload.

## Architecture

```mermaid
sequenceDiagram
    participant Browser as Browser (React and PDF.js)
    participant Edge as Supabase Edge Functions
    participant DB as Postgres and pgvector
    participant Gemini as Gemini API

    Note over Browser,DB: 1. Start an anonymous session
    Browser->>Edge: POST start-session
    Edge->>DB: Store a token hash and session expiry
    Edge-->>Browser: Session token and expiry

    Note over Browser,Gemini: 2. Index a document
    Browser->>Edge: POST ingest with text and token
    Edge->>Edge: Chunk text and retain page numbers
    Edge->>Gemini: Embed the chunks
    Gemini-->>Edge: Chunk vectors
    Edge->>DB: Save chunks and vectors by session
    Edge-->>Browser: Document ID and chunk count

    Note over Browser,Gemini: 3. Ask a question
    Browser->>Edge: POST user-query with question and token
    Edge->>Gemini: Embed the question
    Gemini-->>Edge: Question vector
    Edge->>DB: Search vectors within session
    DB-->>Edge: Matching chunks and sources
    alt Matching chunks found
        Edge->>Gemini: Send question and chunks to Gemini Flash
        Gemini-->>Edge: Response and any cited chunk IDs
        Edge->>Edge: Check cited IDs and resolve pages
        Edge-->>Browser: Answer, clarification, or insufficient evidence
    else No matching chunks
        Edge-->>Browser: Insufficient evidence with no citations
    end
```

PDF.js extracts page text in the browser. The original PDF stays in the browser for viewing. When a reader clicks a citation, the viewer opens the source by document ID and physical page number.

## Run locally

Use Node.js 22.13 or later and npm. Copy [.env.example](.env.example) to `.env.local` in the repository root and choose an API mode.

- **Mock mode** uses local text matching to exercise uploads and citation navigation. Set `VITE_ASK_PDF_API=mock`.
- **Hosted mode** is the default. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for a Supabase project with the Ask PDF Edge Functions deployed. Keep the Gemini API key and Supabase service credentials on the server.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Run `npm run lint` and `npm run build` to check the frontend.

## Evaluation

### Staging results (`development`)

The staging API suite tested 20 questions across three fictional PDFs.

| Stage | Result | What happened |
| --- | ---: | --- |
| Initial run | **16/20 passed** | Three requests returned HTTP 503. One answer missed the original clarification rubric. |
| Retry of the three HTTP 503 cases | **3/3 passed** | Each passed on its next attempt. |
| Case 15 rerun with the revised rubric | **1/1 passed** | The answer gave both correct room fees and cited the handbook. |

All 20 cases eventually passed across those runs. Browser citation clicks were outside the scope of this API evaluation.

The [full staging report](evals/staging-baseline.md) shows each case, its verdict, and what changed between runs.

### Production results (`main`)

**19/20 passed on the first attempt** with uploads paced to respect the session limit. All 20 passed after one case recovered on retry from a Gemini HTTP 503. There were zero rubric failures and zero upload rate-limit errors in this run.

The [full production report](evals/production-results.md) records the API verdicts and the separate browser citation checks.

### Eval file guide

| File | What you'll find |
| --- | --- |
| [`evals/cases.jsonl`](evals/cases.jsonl) | The 20 prepared test cases, one per line. Each lists which PDFs to upload, the question, the expected outcome, and the required facts and citation pages where applicable. |
| [`evals/staging-baseline.md`](evals/staging-baseline.md) | The verdict for every staging case, including first-attempt failures, retries, and the revised rubric for case 15. |
| [`evals/production-results.md`](evals/production-results.md) | Production verdicts, retries, and browser checks for opening cited PDF pages. |
| [`evals/run.mjs`](evals/run.mjs) | The Node.js runner that uploads extracted PDF pages, submits questions, and checks response statuses and source citations. |
| [`evals/README.md`](evals/README.md) | How to run the suite, interpret the runner output, and review answers against the expected evidence. |
| [Quick Start PDF](evals/fixtures/northbridge-quick-start.pdf) | A two-page fixture for basic questions, paraphrases, and answers that span pages. |
| [Member Handbook PDF](evals/fixtures/northbridge-member-handbook.pdf) | A longer fixture with similar room policies and a blank page to test physical page numbering. |
| [Billing Policy PDF](evals/fixtures/northbridge-billing-policy.pdf) | A fixture for refund rules, policy exceptions, and questions with missing evidence. |

### OpenAI evaluation guidance

We followed OpenAI's guidance by designing test cases around Ask PDF's actual tasks, defining expected outcomes before the run, and combining automated citation and status checks with human review of the answers. [OpenAI developer docs on evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)

## React + TypeScript + Vite

The frontend uses React, TypeScript, Tailwind CSS, and Vite with [`@vitejs/plugin-react`](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react). The live frontend is hosted on Vercel.

## React Compiler

The project currently runs without React Compiler. [React Compiler installation guide](https://react.dev/learn/react-compiler/installation)

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
