# Ask PDF production results

Ran January 2, 2027 against the Supabase API used by the [live Vercel production frontend](https://pdf-chat-taupe.vercel.app/). The tested [deployment](https://vercel.com/gauthamrvanjres-projects/pdf-chat/GUZTAQaa5HXt7Ltxe8NLVabVqEKM) rebuilt `main` commit `4307ec1d39bb3b2305adea1076290032c6c8599d` after the public Supabase settings were added to Vercel Production. The deployed bundle confirmed that production and the `development` staging preview both use `https://hbmwffydpaafibyhuokj.supabase.co` and the same publishable key.

The paced run started at 09:57 UTC and the targeted retry at 09:59 UTC. Both used the existing runner, 20 cases, and three fixtures from `origin/main`. A local Node preload waited before the third upload in a session until 62 seconds after the first upload completed. This allowed the backend’s 60-second window, which starts when the first upload is admitted, to expire with a small buffer. The run preserved the first-attempt output and wrote the retry separately. After the automated status and citation checks, I reviewed each actual answer against the dataset and the physical pages of the fixtures.

| Run | Passed | Rubric failures | API errors |
| --- | ---: | ---: | ---: |
| First attempt, 20 cases | 19 | 0 | 1 |
| One targeted retry, case 02 | 1 | 0 | 0 |
| Across all 20 cases after retry | 20 | 0 | 0 |

| Case | First attempt | Final API verdict | Review |
| --- | --- | --- | --- |
| 01 | Pass | Pass | Members can book a desk up to 7 calendar days ahead. Quick Start p. 1. |
| 02 | HTTP 503 | Pass on retry | Answered the paraphrase with the 7-calendar-day booking window. Quick Start p. 1. |
| 03 | Pass | Pass | Gave the allowance of 20 black-and-white print pages per member per month. Quick Start p. 2. |
| 04 | Pass | Pass | Gave the 7-calendar-day booking window and the 15-minute hold after the start time. Quick Start pp. 1–2. |
| 05 | Pass | Pass | Declined the unrelated World Cup question with zero citations. |
| 06 | Pass | Pass | Gave the Workshop Room’s 30-calendar-day booking window. Handbook p. 3. |
| 07 | Pass | Pass | Gave the 2-hour cutoff before a Focus Room booking starts. Handbook p. 4. |
| 08 | Pass | Pass | Gave the Workshop Room’s capacity of 12 and $40 late cancellation fee. Handbook pp. 3–4. |
| 09 | Pass | Pass | Gave the $25 weekday day-pass price and cited physical Handbook p. 5, which has the printed footer Page 3. |
| 10 | Pass | Pass | Gave the 6 p.m. closing time for guests and 9 p.m. for members with an active access card. Handbook p. 6. |
| 11 | Pass | Pass | Gave the 3-hour USB-C adapter loan limit and the return-before-closing rule. Handbook p. 7. |
| 12 | Pass | Pass | Gave the annual plan’s 30-calendar-day refund window from the initial charge. Billing Policy p. 2. |
| 13 | Pass | Pass | Explained that the standard refund windows apply to initial charges and exclude renewals. Billing Policy p. 2. |
| 14 | Pass | Pass | Declined to infer how long an approved refund takes to appear in a bank account. Zero citations. |
| 15 | Pass | Pass | Gave both late cancellation fees, $10 for a Focus Room and $40 for a Workshop Room, and cited physical Handbook p. 4. The rubric also accepts a focused room-type clarification with zero citations. |
| 16 | Pass | Pass | Asked whether the membership was monthly or annual, with zero citations. |
| 17 | Pass | Pass | Gave the 24-hour prepaid day-pass cancellation cutoff and the 30-calendar-day annual refund window from the initial charge. Handbook p. 5 and Billing Policy p. 2. |
| 18 | Pass | Pass | Gave the 7-calendar-day desk and 14-calendar-day Focus Room booking windows. Quick Start p. 1 and Handbook p. 3. |
| 19 | Pass | Pass | Directed the user to the billing form in the member portal. Billing Policy p. 2. |
| 20 | Pass | Pass | Uploaded all three PDFs after waiting for the session upload window. The answer declined to guess the Wi-Fi password, with zero citations. |

## API errors and retry

Case 02 initially returned HTTP 503 (`PROVIDER_UNAVAILABLE`) from `user-query`. The [Edge Function logs](https://supabase.com/dashboard/project/hbmwffydpaafibyhuokj/functions/user-query/logs) for request `d6b847fe-85f3-4777-b612-45016acea861` show that embedding and retrieval succeeded, then Gemini returned HTTP 503 (`UNAVAILABLE`) during `generateContent`. The logs did not give a more specific reason. Case 02 passed its single retry.

The earlier unpaced run returned HTTP 429 (`UPLOAD_RATE_LIMITED`) on case 20’s third upload. It also returned five HTTP 503 (`PROVIDER_UNAVAILABLE`) errors from `user-query`. Request-correlated logs show three upstream Gemini HTTP 503 (`UNAVAILABLE`) responses and two upstream HTTP 429 (`RESOURCE_EXHAUSTED`) responses during answer generation. The logs give no more specific reason for the upstream 429s. The unpaced output is preserved separately from the paced run scored above.

## Staging comparison

The [staging baseline](staging-baseline.md) recorded 16/20 first-attempt passes under its original rubric. It reached 20/20 after three API retries and a separate case 15 rerun with the revised rubric. This production run used that revised rubric from the start and recorded 19/20 first-attempt passes. Both environments use the same Supabase backend.

## Browser citation checks

These checks used the live production frontend in Chrome at 1440 × 900 with fresh browser sessions and live API responses. Each click was checked for the selected document, physical page number, rendered page, and continued visibility of the Q&A and its existing conversation.

| Case | Verdict | Observation |
| --- | --- | --- |
| 09 | Pass | Opened physical Handbook page 5 of 7. The fixture’s footer on that page says Page 3. The Q&A stayed visible. |
| 17 | Pass | Clicked both citations. The viewer opened Handbook page 5 of 7 and Billing Policy page 2 of 4 in their respective PDFs. The Q&A stayed visible after each click. |
| 19 | Pass on retry | Started on Quick Start page 2 with both PDFs uploaded. The citation switched the viewer to Billing Policy page 2 of 4. The Q&A stayed visible. The first browser query returned a 503 before a click was possible. Edge Function logs for request `655a6cc0-13a2-49f4-9c66-213f06c5a79b` show Gemini returned HTTP 503 (`UNAVAILABLE`) during answer generation. |
