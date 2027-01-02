# Ask PDF

Ask questions about uploaded PDFs and open the cited source pages.

## Evaluation

The staging API suite tested 20 questions across three fictional PDFs.

| Stage | Result | What happened |
| --- | ---: | --- |
| Initial run | **16/20 passed** | Three requests returned HTTP 503. One answer missed the original clarification rubric. |
| Retry of the three HTTP 503 cases | **3/3 passed** | Each passed on its next attempt. |
| Case 15 rerun with the revised rubric | **1/1 passed** | The answer gave both correct room fees and cited the handbook. |

All 20 cases eventually passed across those runs. Browser citation clicks were outside the scope of this API evaluation.

- [Staging report](evals/staging-baseline.md) shows each case, its verdict, and what changed between runs.
- [Eval methodology and runner](evals/README.md) explains how the suite was designed, scored, and run.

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
