# RAG-LMX

A local Retrieval-Augmented Generation (RAG) chatbot that lets you ask questions about your own documents. Drop files into the `docs/` folder, ingest them into a vector store, then chat with an LLM that answers using only your content.

## How it works

1. **Ingest** — documents are loaded, split into chunks, embedded with OpenAI, and stored in a local ChromaDB vector database.
2. **Chat** — your question is embedded, the most relevant chunks are retrieved, and GPT-4o-mini generates an answer grounded in those chunks with source attribution.

## Supported file types

`.txt`, `.pdf`, `.docx`, `.doc`, `.md`, `.csv`

## Setup

**Requirements:** Python 3.13+, [uv](https://github.com/astral-sh/uv), Node.js 18+

```bash
git clone <repo-url>
cd RAG-LMX
uv sync
```

Create a `.env` file in the project root:

```
OPENAI_API_KEY=sk-...
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster-url>/?appName=<app-name>
MONGODB_DATABASE=RAG
MONGODB_USERS_COLLECTION=users
BACKEND_PORT=5000
FRONTEND_URL=http://localhost:3000
```

## Usage

### Web UI (recommended)

**1. Start the backend**

```bash
.venv/bin/uvicorn app.api:app --host 127.0.0.1 --port 8000

for windows use  => .venv\Scripts\activate
```

**2. Start the frontend**

```bash
cd frontend
npm install
npm run dev
```

**3. Start the MongoDB user API**

In a separate terminal:

```bash
cd backend
npm install
npm run dev
```

The app opens on a locked sign-in/sign-up page. Sign-up calls `POST http://localhost:5000/api/users/signup` and stores the user's email plus a bcrypt password hash in MongoDB. Sign-in calls `POST http://localhost:5000/api/users/signin`; after a successful sign-in the document chat app is unlocked. Logout clears the local signed-in session.

Uploaded documents and conversations are scoped to the signed-in user. Each user gets their own document folder, ingest registry, Chroma collection, file list, and saved conversation history.

**4. Start backend**

If you did not start the RAG API in step 1, run:

```bash
uv run uvicorn app.api:app --host 127.0.0.1 --port 8000
```

Open [http://localhost:3000](http://localhost:3000). Upload documents via the sidebar, then start chatting.

### CLI

**1. Add documents** — place supported files into the `docs/` folder.

**2. Ingest**

```bash
python -m app.main ingest

for windows use => uv run python -m app.main ingest

```

**3. Chat**

```bash
python -m app.main chat

for windows use => uv run python -m app.main chat

```

Type your question at the prompt. Type `quit` to exit.

## Features

- **Drag-and-drop upload** — drop files into the sidebar; ingestion runs automatically
- **Streaming responses** — answers appear token-by-token as they are generated
- **Source attribution** — each answer shows which document and page the answer came from
- **New Chat** — clear the conversation and start fresh without re-uploading documents
- **File status tracking** — sidebar shows uploading → processing → ready states per file

## Project structure

```
app/
  api.py             # FastAPI server (REST + streaming endpoints)
  config.py          # models, paths, chunk settings
  document_loader.py # loads files from docs/
  text_splitter.py   # splits documents into chunks
  vector_store.py    # ChromaDB ingestion and retrieval
  retriever.py       # vector store retriever wrapper
  rag_chain.py       # LangChain LCEL chain + ask()
  main.py            # CLI entrypoint (ingest | chat)
  file_registry.py   # tracks which files have been ingested
frontend/
  src/
    app/             # Next.js App Router pages and API proxy routes
    components/      # React UI components
    lib/             # hooks, API client, stream parser, types
docs/                # drop your documents here
chroma_db/           # persisted vector database (auto-created)
tests/               # unit tests
```

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/upload` | Upload a document file |
| `POST` | `/ingest` | Ingest uploaded files into the vector store |
| `POST` | `/chat` | Stream a chat response (text/plain, newline-delimited) |
| `GET` | `/files` | List documents and their ingestion status |

### User API endpoints

Run from the `backend/` folder with `npm run dev`.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/users/signup` | Create a user with `email` and `password` |
| `POST` | `/api/users/signin` | Sign in with `email` and `password` |
| `POST` | `/api/users` | Backward-compatible create user endpoint |
| `GET` | `/api/conversations?userId=<id>` | Load a user's saved conversations |
| `POST` | `/api/conversations` | Create a saved conversation |
| `PUT` | `/api/conversations/:id` | Update a saved conversation |

## Configuration

All tunable parameters are in `app/config.py`:

| Setting | Default | Description |
|---|---|---|
| `EMBEDDING_MODEL` | `text-embedding-3-small` | OpenAI embedding model |
| `LLM_MODEL` | `gpt-4o-mini` | OpenAI chat model |
| `CHUNK_SIZE` | `1000` | Max characters per chunk |
| `CHUNK_OVERLAP` | `200` | Overlap between chunks |
| `RETRIEVER_K` | `4` | Number of chunks retrieved per query |

## Running tests

```bash
python -m pytest tests/
```
