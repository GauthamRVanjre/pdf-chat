# Ask PDF Codex rules

## Frontend

- Use React, TypeScript, Vite, and Tailwind CSS. Define the dark palette and typography as Tailwind theme tokens.
- Place the workspace in `src/pages/homepage/HomePage.tsx`. Keep its PDF pane, Q&A pane, and divider in `src/pages/homepage/components/`. Use `HomePage.css` for page-specific CSS where Tailwind utilities are insufficient.
- Keep workspace constants in `src/pages/homepage/constants.ts`, including the initial split and supported resize limits. Keep API types and clients outside the page folder when they are shared across features.
- Open the PDF on the left at 75% of the available pane width and Q&A on the right. Let users drag the divider and resize it with the keyboard. Give both panes minimum widths. On mobile, let users switch between Q&A and a full-width PDF view.
- Route citations by `documentId` and one-based physical `pageNumber`. Open the cited PDF at that page and preserve the Q&A state.
- Keep the mock and live API clients on the approved TypeScript contract. Leave `supabase/` to the backend owner.
- Verify the default split, pointer and keyboard resizing, the mobile view switch, and citation navigation. Run the build and lint checks after frontend code changes.
