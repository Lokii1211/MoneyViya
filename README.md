# Viya • Track everyday spending in rupees

**How much is left for today?** [Try a ₹500 sample day](https://heyviya.vercel.app/?utm_source=github&utm_medium=readme#demo) or [calculate a daily limit until payday](https://heyviya.vercel.app/daily-budget-calculator.html?utm_source=github&utm_medium=readme). Both work without an account.

[Join the Android tester list](https://heyviya.vercel.app/android-beta?utm_source=github&utm_medium=readme) · [Account deletion](https://heyviya.vercel.app/account-deletion)

## How to start

1. [Create a free account](https://heyviya.vercel.app/auth?mode=register) to keep a ledger. No bank connection is required.
2. In Money, tap Add and record a purchase. You can also try “Lunch-ku ₹180 spend pannen” in chat. Confirm the amount in Money.
3. Set your daily limit in Budget. Money and Report use the Indian calendar. Pick a month in Money to export a CSV.

[Privacy](https://heyviya.vercel.app/privacy) · [Help](https://heyviya.vercel.app/help) · [Release and launch plan](docs/Viya-Launch.md)

The web app supports phone and password sign-in. The repository also contains mobile builds and provider-dependent integrations. WhatsApp login, bank sync, Gmail and paid subscriptions are unavailable in this release.

## 🏗️ Architecture & Technology Stack

| Layer | Technologies & Services |
|---|---|
| **Frontend** | React 19 (`19.2.4`), Vite (`8.0.4`), Zustand (`5.0.12`), Framer Motion, Vanilla CSS Design System |
| **Mobile** | Capacitor (`8.3.3`) for Android & iOS (`com.viyanexus.viya`) |
| **Backend & API** | Python Serverless Functions on Vercel (`frontend/api/*.py`, `@vercel/python`) |
| **Database** | Supabase PostgreSQL + **pgvector** (1536-dim cosine similarity) |
| **Chat LLM** | Groq — LLaMA 3.3 70B (`llama-3.3-70b-versatile`) |
| **Vision / OCR** | Groq — `meta-llama/llama-4-scout-17b-16e-instruct` |
| **Embeddings** | OpenAI `text-embedding-3-small` (1536 dimensions) |
| **WhatsApp Integration** | Meta WhatsApp Cloud API (`frontend/api/whatsapp.py`, Graph API v21.0) |
| **Scheduled Tasks** | GitHub Actions (`.github/workflows/reminders.yml`) + Vercel Cron (`vercel.json`) |

### Repository Structure

```
├── .github/workflows/
│   ├── ci-cd.yml                     # Continuous integration, linting & test pipeline
│   └── reminders.yml                 # 15-minute reminder scheduler
├── database/
│   ├── 00_consolidated_migration.sql # Idempotent master PostgreSQL schema & indexes
│   └── supabase_schema.sql           # Base table definitions
├── frontend/
│   ├── android/                      # Native Android project (Capacitor)
│   ├── api/                          # Serverless backend functions
│   │   ├── chat.py                   # App chat, Groq actions agent, OCR, PDF reader
│   │   ├── whatsapp.py               # Meta WhatsApp Cloud API webhook & OTP auth
│   │   ├── whatsapp_client.py        # Centralized WhatsApp Graph API sender
│   │   ├── whatsapp_utils.py         # E.164 phone number normalizer
│   │   ├── _rag.py                   # Hybrid retriever (BM25 + vector + RRF + KG + KB)
│   │   ├── _intent_gate.py           # Pure-Python ML intent gate inference
│   │   ├── intent_gate_model.json    # Trained ML model weights
│   │   ├── bank-connect.py           # Setu Account Aggregator integration
│   │   ├── sms/process.py            # Indian bank SMS parser endpoint
│   │   ├── auth/gmail/               # Gmail OAuth & email intelligence
│   │   └── cron/                     # check-reminders, morning-brief, weekly-summary, ...
│   ├── src/                          # React application (pages, components, stores)
│   ├── capacitor.config.ts           # Capacitor mobile app configuration
│   └── package.json
├── ml/
│   ├── train_intent_gate.py          # Model trainer (scikit-learn TF-IDF + Logistic Regression)
│   └── README.md
└── tests/
    ├── data/intent_dataset.jsonl     # Labeled NLP intent dataset (200+ samples)
    ├── test_actions_offline.py       # Offline action parser & duplicate guard test suite
    └── eval_rag.py                   # Live intent & grounding accuracy evaluation harness
```

---

## 🧠 The Grounded RAG & Intent Gate System

### 1. Hybrid Retrieval Architecture (`frontend/api/_rag.py`)
Groq LLaMA is used strictly for final conversational generation. All knowledge and contextual memory are injected from Viya's multi-layered retrieval system:
- **Lexical + Vector Fusion**: Combines PostgreSQL Full-Text Search (`plfts`) with cosine distance (`pgvector`) via **Reciprocal Rank Fusion (RRF)**.
- **Strict Similarity Floors**: A strict cosine similarity threshold (`0.25` for personal data, `0.30` for news and knowledge base) filters out unrelated nearest-neighbor noise.
- **Knowledge Graph Walk**: Performs 1-hop traversal across `kg_edges` to connect related financial dependencies (e.g. goals stalling due to competing EMIs).
- **Curated Knowledge Base**: Pre-seeded with expert Indian financial facts (tax saving strategies, term insurance, emergency funds, SIP investing).

### 2. Multi-Tier Guardrails Against Phantom Logs
1. **Prompt Engineering (LOG vs. ASK)**: Explicitly separates event logging commands (*"spent 500 on dinner"*) from status queries (*"did you log my dinner?"*).
2. **Offline-Trained ML Intent Gate (`_intent_gate.py`)**:
   - A linear classifier trained on 200+ multilingual samples in `tests/data/intent_dataset.jsonl`.
   - Runs in **pure Python with zero runtime dependencies** and sub-millisecond latency.
   - Suppresses database write actions if the user query is identified as a question with ≥95% precision.
3. **Duplicate Guard (`recent_duplicate`)**: Prevents near-identical transactions or check-ins written within a 3-minute window.

---

## 🚀 Setup & Local Development

### 1. Database setup

Use an isolated Supabase project with the current application schema. The consolidated SQL is historical. Verify schema compatibility before applying the incremental releases in database/. Apply 02 and provision the matching server credential fingerprint privately. Verify the API readiness response before enforcing 03. Apply 04 through 06 in order. Never run the historical installer on a live project. See [release notes](docs/Viya-Launch.md).

### 2. Environment variables

The Python functions read VIYA_DB_URL, VIYA_PUBLISHABLE_KEY, VIYA_SERVER_TOKEN, AUTH_SECRET and CRON_SECRET on the server. Each environment needs independent credentials. Keep production credentials out of preview builds, browser code and version control. Chat requires GROQ_API_KEY. Embeddings optionally use OPENAI_API_KEY.

### 3. Frontend Web App
```bash
cd frontend
npm ci
npm test
npm run dev        # Start local development server (http://localhost:5173)
npm run build      # Production build
```

### 4. Capacitor Mobile Build (Android)
```bash
cd frontend
npm run build
npx cap sync android
npx cap open android   # Opens Android Studio for APK / Play Store bundle build
```

---

## 🧪 Testing & Model Training

```bash
# 1. Deterministic action parsing & duplicate guard test suite (20/20 PASS)
python3 tests/test_actions_offline.py

# 2. Retrain the pure-Python ML Intent Gate model
python3 ml/train_intent_gate.py

# 3. Live RAG Intent & Grounding evaluation (requires live deployment or local server)
python3 tests/eval_rag.py
```

---

## 📄 License & Attribution

Built with 💚 by the Viya Team.  
*Viya — Your money, health, and habits, on autopilot.*
