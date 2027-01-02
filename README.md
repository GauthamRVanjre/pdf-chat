# Ask PDF

Ask questions about uploaded PDFs and open the cited source pages.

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
| [`evals/run.mjs`](evals/run.mjs) | The Node.js runner that uploads extracted PDF pages, submits questions, and checks response statuses and source citations. |
| [`evals/README.md`](evals/README.md) | How to run the suite, interpret the runner output, and review answers against the expected evidence. |
| [Quick Start PDF](evals/fixtures/northbridge-quick-start.pdf) | A two-page fixture for basic questions, paraphrases, and answers that span pages. |
| [Member Handbook PDF](evals/fixtures/northbridge-member-handbook.pdf) | A longer fixture with similar room policies and a blank page to test physical page numbering. |
| [Billing Policy PDF](evals/fixtures/northbridge-billing-policy.pdf) | A fixture for refund rules, policy exceptions, and questions with missing evidence. |

### OpenAI evaluation guidance

We followed OpenAI's guidance by designing test cases around Ask PDF's actual tasks, defining expected outcomes before the run, and combining automated citation and status checks with human review of the answers. [OpenAI developer docs on evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)

## React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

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
