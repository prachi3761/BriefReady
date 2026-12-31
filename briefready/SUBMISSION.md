# BriefReady: Round 2 submission text

## Completed features
- Paste one request (up to 8,000 characters) and see it beside the review. No login.
- Every point is labelled Confirmed, Unclear or Missing. Confirmed and Unclear points show the client's exact words, and clicking one highlights them in the request.
- Vague words such as "modern", "simple" and "ASAP" are flagged with two possible readings.
- Editable brief built from confirmed points only. Everything else says "To be confirmed".
- Editable deliverables checklist.
- Ranked client questions, top five ticked. Copy the brief or the questions in one click.
- Coverage Map: text that no item cites is dashed, and the user decides what to do with it.
- Reply Loop: paste the client's reply and see Resolved, Changed, New and Still open, each with a quote.
- Blocking gap count, label changes, undo, sample requests and a phone layout.

## Technology and implementation
React, TypeScript, Vite and Tailwind CSS. The rule engine runs in the browser and works with no API key. An optional serverless function can call any OpenAI-compatible model; its key stays on the server and its output is checked with Zod, retried once, and passed through the same Evidence Lock.

The Evidence Lock runs five checks before anything is Confirmed: exact quote match, no invented numbers or names, no negation or doubt, no vague word, and no conflicting values. There are 42 automated tests, including 1,500 random inputs.

We wrote 20 new requests after the rules were finished. On the first run the tool found 66 of 67 planted gaps, flagged 5 of 6 vague terms and recognised 41 of 51 stated facts. We fixed those misses, and it now finds every planted gap in all 40 requests. All 166 Confirmed items have an exact quote. We wrote the requests ourselves. User testing has not been measured yet.

## Changes from the original plan
- Rules always run, and AI is an optional second reader. The plan had AI first and rules as the fallback. This way the product works without a key and does not stop if a provider fails.
- "Build a modern website quickly" now shows five blocking gaps, not four, because a vague deadline blocks work as much as a missing one.
- Text and images are tracked separately. "I will send photos" does not settle who writes the text.
- Uncited text can be confirmed, turned into a question or dismissed. The plan only highlighted it.
- Relative dates such as "by Friday" are marked Unclear, because no calendar date can be proved.

## Three improvements for Round 3
1. **Hindi and Hinglish requests.** Users paste a message such as "payment nahi chahiye, jaldi banana hai" and get the same labels and quotes. Pass test: at least 80% of planted gaps found in 20 new Hinglish requests.
2. **WhatsApp chat import.** Users paste an exported chat. Each quote shows the sender and date, so "by Friday" can be tied to a real date. Pass test: the latest message wins, and the older one is still shown.
3. **Version history and scope-change record.** Users see every version of the brief and copy a record of what changed. Pass test: any two versions can be compared, with a client quote for each change.
