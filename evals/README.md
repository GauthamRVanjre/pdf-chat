# Ask PDF evaluation

The suite has 20 labeled questions and three fictional, text-based PDF fixtures. Each line in `cases.jsonl` specifies the PDFs to upload, the question, the expected status, and any required facts and evidence. Page numbers count from the first physical PDF page, including covers and blank pages.

## Recorded staging results

The [staging report](staging-baseline.md) shows the actual verdict for each of the 20 cases and the reason for any failure or retry.

## Methodology

The suite follows selected practices from the OpenAI developer guide. [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)

- Use a task-specific dataset. The fictional fixtures test document-grounded answers, physical page citations, clarification, and abstention. Cases include paraphrases, blank pages, and answers that draw on multiple PDFs.
- Define success before running each case. The dataset lists the expected response status, required facts, and supporting document pages where applicable.
- Combine automated checks with human review. The runner checks statuses and citation evidence. Human review checks factual accuracy, grounding, and whether a clarification or abstention fits the question.
- Keep the baseline and document changes. The report separates first attempts from retries and preserves the original result when a rubric changes.

## Run the suite

Install the repository’s dependencies with `npm ci` and use a Node version supported by the project. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in your environment or in a local env file. Use the public client key for the target environment.

```sh
node --env-file=.env.local evals/run.mjs evals/staging-results.local
```

The runner extracts the fixture PDFs with PDF.js, sends their numbered pages to the live ingest endpoint, and submits the questions to the live query endpoint. It groups cases by their upload set and asks at most five questions per session. The optional output path defaults to `evals/results.local`. The JSON report records each response, its expected outcome, query latency, and request ID when available.

Repeat `--case <id>` to rerun a subset. Use a separate output file to preserve the original results.

## Interpret the runner output

- **review** means the status, response shape, and citation checks passed. Grade against the outcome matching the returned status in `expected` or `acceptedAlternatives`. Compare the answer with that outcome's required facts, evidence, and rubric. Accept faithful paraphrases. For clarification, check that it asks for the right missing detail. For abstention, check that it declines without guessing.
- **fail** means an automatic check failed. The runner explains the mismatch. Each citation must match an uploaded document and its physical page text. Every required page must be cited with its labeled evidence.
- **error** means the API call or setup failed. Report these cases separately when summarizing answer quality.

A nonzero exit code indicates an automatic failure or a run error. A zero exit code means the returned responses are ready for review. The runner exercises the live API. Citation clicks in the browser require a separate UI check.
