# Forecast editorial review guide

Use this guide when reviewing a generated pack of 36 forecasts (12 signs × day/week/month). Review the exact preview artifact, not a regenerated copy: the approval manifest is bound to the preview's SHA-256, so any content change requires a new preview and a fresh review.

## Review each forecast

Mark **approved** only when all checks pass:

1. **Meaning:** the central thought is clear on first reading and fits the sign's assigned solar-house topics without claiming certainty about personal events.
2. **Period:** a daily forecast gives a useful near-term focus; a weekly forecast describes a coherent week; a monthly forecast gives a broader direction rather than stretching one day's advice across a month.
3. **Astronomical wording:** exact events are presented as exact; sampled windows are explicitly approximate (for example, “около”); no sentence implies a sampled window is an exact event time.
4. **Natural Russian:** wording is idiomatic, grammar and case agreement are correct, and there are no awkward repetitions or overloaded sentences.
5. **Distinctiveness:** the text is not a near-copy of another sign's forecast for the same period. Reusing the same real transit is acceptable; reusing the same generic interpretation without a sign-specific house context is not.
6. **Actionability:** the recommendation contains a realistic next step. The caution identifies a meaningful risk rather than repeating the recommendation in negative form.
7. **Tone:** premium, calm, respectful, non-alarmist; no deterministic promises, fear-based claims, or medical/financial/legal instructions.
8. **Traceability:** source events are present and their titles/dates make sense for the displayed period.

## How to record a decision

- Approve only the exact forecast key shown in the report: sign|period|start|end.
- If a forecast needs edits, leave it unapproved and put a specific correction in the notes (quote the phrase and propose the intended meaning).
- Do not approve a whole sign or period by implication; all 36 entries require an explicit decision.
- If any text is edited or the preview is regenerated, discard the old approval file and review the new hash-bound pack.

## Release gate

Editorial approval is necessary but not sufficient for publication. Before enabling a schedule, separately verify archive integrity, backup/restore, production data compatibility, and the publication workflow in a non-production test. Keep scheduled publishing disabled until those checks pass.
