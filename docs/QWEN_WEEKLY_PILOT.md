# Qwen weekly forecast pilot

This is an isolated experiment. It does not publish forecasts, update
`horoscope.json`, change the frontend, or alter the scheduled production job.

## Scope

- One sign (default: Aries / Овен).
- The upcoming calendar week.
- At most three events selected by the existing Astro event-ranking logic.
- Only each selected event's ID, date, type, title, and compact interpretation
  are sent to Qwen.
- Qwen returns a forecast, recommendation, caution, short rationale, and the
  source event IDs it used.
- The result is a local candidate marked `published: false`.

The annual forecast dataset is out of scope and remains untouched. Annual copy
is prepared by ChatGPT once per year.

## Dry run (no Qwen request)

From the repository root:

```bash
python qwen_forecast_pilot.py --sign Aries --max-events 3 --output qwen-pilot-input.json
```

This calculates the upcoming week's facts and writes the compact request payload.
It does not require an API key and does not call an external model.

## One explicit Qwen request

Use Alibaba Cloud Model Studio's OpenAI-compatible Chat Completions endpoint.
Set these environment variables locally; never commit them or paste the API key
into source code:

- `QWEN_API_KEY`: Model Studio API key.
- `QWEN_BASE_URL`: workspace-specific Singapore endpoint ending in
  `/compatible-mode/v1`.
- `QWEN_MODEL`: exact model identifier shown in Model Studio with free quota.
- `QWEN_FREE_QUOTA_CONFIRMED=1`: explicit confirmation that free quota remains
  and pay-as-you-go billing cannot be triggered.

Then run:

```bash
python qwen_forecast_pilot.py --sign Aries --max-events 3 --call-qwen --output qwen-pilot-result.json
```

The script caps output at 450 tokens, validates the response schema and rejects
source event IDs that were not supplied. It reports token usage when returned
by the API. A failed validation does not create a publishable forecast.

## Cost and safety gate

Model Studio's free quota is region- and model-specific. Its documentation says
that free quota is for real-time inference and that billing may switch to
pay-as-you-go after the quota is exhausted. Therefore do not set
`QWEN_FREE_QUOTA_CONFIRMED=1` until the account's remaining quota and billing
settings have been checked. The guard is a deliberate stop, not a billing cap.

Official references:
- [OpenAI-compatible Qwen API](https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope)
- [Model Studio free quota](https://www.alibabacloud.com/help/en/model-studio/new-free-quota)

## Acceptance for this experiment

1. Astro returns real dated events for the selected sign and week.
2. The prompt contains no more than three events.
3. Qwen's text is coherent, specific to the supplied facts, and useful.
4. The model invents no astronomical facts or event IDs.
5. The response is short enough for the product's forecast fields.
6. Token usage is recorded.
7. No result is published automatically.

Only after reviewing this single example should the test expand to another sign
or period.
