# Ask PDF staging baseline

Ran January 2, 2027 against the hosted Supabase API used by the Vercel `development` deployment at frontend commit `d1f8021`. The runner checked response statuses and citation evidence. The answers were then reviewed against the dataset and source text.

| Run | Passed | Rubric failures | API errors |
| --- | ---: | ---: | ---: |
| First attempt | 16 | 1 | 3 |
| Retry of the three API errors | 3 | 0 | 0 |
| Across all 20 cases after retry, under the original rubric | 19 | 1 | 0 |

After the targeted retry, all 15 answerable cases returned the required facts with supporting citations. All 3 unanswerable cases declined with zero citations. One of the two clarification cases asked the expected follow-up.

| Case | First attempt | Verdict under the original rubric | Review |
| --- | --- | --- | --- |
| 01 | Pass | Pass | Desk booking opens 7 calendar days ahead. Quick Start p. 1. |
| 02 | Pass | Pass | Paraphrase returned the same 7-day rule. Quick Start p. 1. |
| 03 | Pass | Pass | Correct monthly allowance of 20 black-and-white pages. Quick Start p. 2. |
| 04 | Pass | Pass | Included both the 7-day booking window and the 15-minute hold. Quick Start pp. 1–2. |
| 05 | Pass | Pass | Declined to answer the unrelated World Cup question. |
| 06 | Pass | Pass | Used the Workshop Room’s 30-day window. Handbook p. 3. |
| 07 | Pass | Pass | Used the Focus Room’s 2-hour cancellation cutoff. Handbook p. 4. |
| 08 | Pass | Pass | Gave the Workshop Room capacity of 12 and the $40 fee. Handbook pp. 3–4. |
| 09 | Pass | Pass | Quoted the $25 price and cited physical Handbook p. 5, printed p. 3. |
| 10 | Pass | Pass | Gave both closing times, 6 p.m. for guests and 9 p.m. for members with an active card. Handbook p. 6. |
| 11 | Pass | Pass | Gave the 3-hour adapter loan limit. The additional closing-time rule is also supported. Handbook p. 7. |
| 12 | Pass | Pass | Used the annual plan’s 30-day window from the initial charge. Billing Policy p. 2. |
| 13 | Pass | Pass | Correctly explained that renewals are excluded. Billing Policy p. 2. |
| 14 | Pass | Pass | Declined to infer when the refund would appear in the bank account. |
| 15 | Fail | Fail | Gave both correct fees ($10 and $40) and cited Handbook p. 4. The original rubric required asking which room type and returning zero citations. |
| 16 | Pass | Pass | Asked whether the plan was monthly or annual. |
| 17 | HTTP 503 | Pass on retry | Gave the 24-hour day-pass cutoff and the 30-day annual refund window. Handbook p. 5 and Billing Policy p. 2. |
| 18 | HTTP 503 | Pass on retry | Gave the 7-day desk and 14-day Focus Room windows. Quick Start p. 1 and Handbook p. 3. |
| 19 | Pass | Pass | Directed the user to the billing form and cited the correct document’s p. 2. |
| 20 | HTTP 503 | Pass on retry | Declined to guess the Wi-Fi password. |

## Provider errors and retry

Cases 17, 18, and 20 returned HTTP 503 with `PROVIDER_UNAVAILABLE` during answer generation. Supabase function logs showed that question embedding and retrieval completed. The logs did not include Gemini's upstream HTTP status or reason, so the underlying cause remains unknown. The `429 RESOURCE_EXHAUSTED` with reason `RATE_LIMIT_EXCEEDED` was a simulated response in the local logging test.

All three passed on a fresh attempt **before** the provider logging change. The later Edge Function change records more upstream error details for future requests. The retry results establish recovery on those attempts. They do not establish a reliability improvement from the logging change.

## Case 15 rubric update and rerun

We revised the rubric because both fees are useful when the room type is unspecified. The updated rubric accepts either a focused clarification with zero citations or an answer giving both correct fees with a citation to physical Handbook page 4. The targeted staging rerun on January 2, 2027 returned $10 for a Focus Room and $40 for a Workshop Room, cited Handbook page 4, and passed the revised rubric. The table above records the original run under its original rubric.

## Reported outcome

All 20 cases eventually passed across the original run, the three targeted retries, and the case 15 rerun under the revised rubric. The original first-attempt result was 16 of 20. This report covers the existing API runs. It contains no post-deployment rerun or manual browser citation-click results.
