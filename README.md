# BriefReady

### No quote, no "Confirmed."

**Turn vague client requirements into clear, evidence-backed project briefs.**

BriefReady is an evidence-locked AI-powered project brief builder that helps developers, freelancers and agencies understand exactly what a client wants before starting a project.

Paste a client's request and BriefReady extracts requirements, identifies missing information, flags ambiguity, generates an editable project brief and prepares the right questions to ask.

Every confirmed requirement is backed by the client's exact words. No assumptions. No invented requirements.

## Screenshots

<img width="1920" height="860" alt="Screenshot (218)" src="https://github.com/user-attachments/assets/cfa102dd-a628-4b81-9411-538bce453357" />

<img width="1911" height="861" alt="Screenshot (219)" src="https://github.com/user-attachments/assets/87399247-8eb7-4570-b7a9-dcdc5e4a9ce2" />

<img width="1897" height="875" alt="Screenshot (220)" src="https://github.com/user-attachments/assets/226f25de-d641-4809-87a8-8a1c7daa9c0a" />

<img width="1897" height="875" alt="Screenshot (221)" src="https://github.com/user-attachments/assets/b38209e1-e287-4849-8a82-6d693d788b6d" />





---

## ✨ Key Features

- **Smart Requirement Extraction:** Extract deliverables, pages, features, deadlines, budgets, responsibilities and constraints from client requests.
- **Evidence Lock:** Five verification checks ensure that no requirement is marked Confirmed without supporting evidence.
- **Three-Level Classification:** Organize requirements into Confirmed, Unclear and Missing.
- **Exact Quote Verification:** Every confirmed requirement retains its original client quote with source highlighting.
- **Ambiguity Detection:** Identify vague expressions and show two possible interpretations instead of making assumptions.
- **Coverage Map:** Highlight text that has not been reviewed and let users confirm, question or dismiss it.
- **Editable Project Brief:** Generate and manually edit a structured project brief.
- **Deliverables Checklist:** Create an actionable checklist based on extracted requirements.
- **Smart Follow-up Questions:** Generate prioritized questions to resolve missing or unclear information.
- **Reply Loop:** Process client responses and identify resolved, changed, new and still-open requirements.
- **Manual Controls:** Edit, change, remove and undo requirement updates.
- **Privacy-First Rule Engine:** Core extraction works directly in the browser without sending client data anywhere.
- **Optional AI Extraction:** Integrate OpenAI-compatible models through a secure serverless function.

---

## 🔄 How It Works

1. **Paste:** Add a client request of up to 8,000 characters or choose a sample.
2. **Extract:** Identify project requirements, deliverables, dates, budgets and constraints.
3. **Verify:** Run every extracted item through five Evidence Lock checks.
4. **Review:** Inspect Confirmed, Unclear and Missing items with original source quotes.
5. **Generate:** Create an editable brief, deliverables checklist and prioritized client questions.
6. **Reply:** Paste the client's response and automatically update the requirements with supporting evidence.

---

## 🔐 The Evidence Lock

The core innovation behind BriefReady is its five-stage verification system.

| Check | What it verifies |
|---|---|
| Quote | Exact character-for-character source match |
| Detail | Numbers and names must exist in the supporting quote |
| Meaning | Detects negations, conditions and uncertain statements |
| Vague Words | Prevents ambiguous terms from being marked Confirmed |
| Conflict | Detects conflicting deadlines, budgets and page counts |

**Core principle:** A matching quote proves the wording, not the meaning. Human review remains essential.

---

## 🏗️ Architecture & Tech Stack

**Frontend**
- React 19
- TypeScript
- Vite
- Tailwind CSS

**Core Engine**
- TypeScript-based browser rule engine
- Evidence Lock verification
- Requirement extraction and classification
- Coverage Map and Reply Loop

**AI Integration**
- OpenAI-compatible API support
- Serverless extraction function
- Zod schema validation
- Server-side API key protection
- One retry with rule-engine fallback

**Testing**
- 42 automated tests
- 1,500 random inputs
- 40 synthetic evaluation requests

---

## 📊 Evaluation Results

Tested against 40 synthetic client requests containing deliberately planted gaps and ambiguous requirements.

| Evaluation Metric | Result After Fixes |
|---|---:|
| Planted gaps detected | 132/132 |
| Vague terms flagged | 22/22 |
| Stated facts recognised | 109/110 |
| Confirmed items with exact quotes | 166/166 |

*The first-run evaluation on the unseen second test set was 66/67 for planted gaps and 61/61 for exact-quote confirmation.*

---

## 🚀 Getting Started

### Prerequisites

- Node.js 22
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/prachi3761/BriefReady.git

# Navigate to the project
cd BriefReady

# Install dependencies
npm install

# Start development server
npm run dev
```

Open `http://localhost:5173` in your browser.

### Run Tests

```bash
npm test
```

### Run Evaluation

```bash
npm run eval
```

---

## 🤖 Optional AI Configuration

BriefReady works without an AI API key using its browser-based rule engine.

To enable AI-powered extraction:

1. Copy `.env.example` to `.env.local`.
2. Configure your OpenAI-compatible provider endpoint and credentials using the documented `LLM_` variables.
3. Deploy the application with the required server-side environment variables.

AI-generated requirements pass through the same Evidence Lock verification before being displayed.

---

## 🌐 Deployment

**Vercel (Recommended)**

1. Import the GitHub repository into Vercel.
2. Use the included `vercel.json` configuration.
3. Add the four `LLM_` environment variables if enabling AI extraction.
4. Deploy your application.

**Static Hosting**

```bash
VITE_STATIC=1 npx vite build
```

This generates a self-contained `dist/index.html` for static hosting.

---

## ⚠️ Current Limitations

- Full Hindi and Hinglish requirement extraction is not yet supported.
- Unusual English phrasing may remain unreviewed and appear in the Coverage Map.
- AI extraction requires provider configuration.
- API rate limiting is currently per server instance.
- Human review is still necessary to validate the meaning of client requirements.

---

## 🛣️ Roadmap – Round 3

1. **Hindi & Hinglish Support:** Extract and verify requirements from multilingual client requests.
2. **WhatsApp Chat Import:** Import exported conversations with sender names and timestamps to track changing requirements.
3. **Version History:** Compare brief versions and generate evidence-backed scope-change records.

---

## 👩‍💻 Team

**Team:** prachi3761

- **Prachi** – Frontend and Backend Development, Editor, AI Extraction, Evidence Verification and Security.
- **Ayush Upadhyay** – Product, Design, Research, Quality Assurance and Testing.

---

## 💡 Our Philosophy

> A requirement should never be confirmed just because it sounds reasonable. It should be confirmed because the client actually said it.

**BriefReady — Build with clarity. Deliver with confidence.**
