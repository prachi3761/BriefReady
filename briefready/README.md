# BriefReady

**No quote, no "Confirmed."** Paste a vague project request and get an editable brief, a deliverables checklist and questions for the client. Every confirmed point carries the client's exact words.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 42 tests
npm run eval     # 40 synthetic requests with planted gaps
```

Needs Node 22. It works with no API key: the rule engine runs in the browser and sends nothing anywhere.

### Optional AI extraction

Copy `.env.example` to `.env.local` and fill in any OpenAI-compatible endpoint. The key stays in the serverless function `api/extract.ts`. AI output passes through the same Evidence Lock as the rules. If the provider fails, the app says so and uses the rules alone.

## Deploy

- **Vercel:** import the repository. `vercel.json` has the settings. Add the four `LLM_` variables only if you want AI extraction.
- **Any static host:** `VITE_STATIC=1 npx vite build` writes one self-contained `dist/index.html`.

## How it works

1. **Extract** (`src/engine/extract.ts`, optionally `api/extract.ts`). Proposes items as `{ type, field, claim, quote }`.
2. **Lock** (`src/engine/lock.ts`). An item is Confirmed only if it passes every check:
   - Quote: found character for character, and code works out the position. No match means the item is dropped.
   - Detail: numbers and names in the claim are also in the quote.
   - Meaning: no negation, condition or hedge applies, including across lists ("no login, payments or chat").
   - Vague words: no term with two readings.
   - Conflict: the text does not give two different deadlines, budgets or page counts.
3. **Derive** (`src/engine/derive.ts`). Missing items, blocking gaps, ranked questions, Coverage Map, brief and checklist are all computed from the items.
4. **Reply Loop** (`src/engine/reply.ts`). A reply is a new source. It runs through the same extractor and lock, then resolves, changes or adds items, each with a quote from the reply.

A matching quote proves the wording, not the meaning. A person reviews every label and sends every message.

## Known limits

- The rules read English best. A few Hindi words (nahi, jaldi, shayad) are handled; full Hinglish is planned for Round 3.
- Unusual phrasing may not be extracted. The Coverage Map shows that text as "not reviewed" so that it is not lost.
- The API rate limit is per server instance.
- The team wrote both evaluation sets. The fair number is the first run on set B, before any fix.

## Evaluation

| Measure | Set B, first run | Both sets, after fixes |
| --- | --- | --- |
| Planted gaps found | 66 of 67 | 132 of 132 |
| Vague terms flagged | 5 of 6 | 22 of 22 |
| Stated facts recognised | 41 of 51 | 109 of 110 |
| Confirmed items with an exact quote | 61 of 61 | 166 of 166 |
