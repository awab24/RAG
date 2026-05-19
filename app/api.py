from fastapi import FastAPI, HTTPException , UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.document_loader import load_documents
from app.text_splitter import split_documents
from app.vector_store import ingest_documents, delete_document
from app.rag_chain import build_rag_chain, stream_ask
from app.config import safe_user_id, user_collection_name, user_docs_dir, user_registry_path
from app.file_registry import load_registry, remove_from_registry

import json


chains = {}

def get_user_context(user_id: str):
    safe_id = safe_user_id(user_id)
    return user_docs_dir(safe_id), user_registry_path(safe_id), user_collection_name(safe_id)


def get_chain_and_retriever(collection_name: str):
    if collection_name not in chains:
        chains[collection_name] = build_rag_chain(collection_name)
    return chains[collection_name]

def invalidate_chain(collection_name: str):
    chains.pop(collection_name, None)


app = FastAPI(title="RAG-LMX")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class QuestionRequest(BaseModel):
    question: str
    userId: str

@app.get("/health")
def health():
    return {"status": "ok"}


@app.get('/')
def home():
    return {'message': 'Server is running '}


@app.post("/ingest")
def ingest(body: dict):
    try:
        docs_dir, registry_path, collection_name = get_user_context(str(body.get("userId", "")))
        documents = load_documents(docs_dir, registry_path)
        if not documents:
            return {"message": "No new documents to ingest."}
        chunks = split_documents(documents)
        ingest_documents(chunks, collection_name)
        invalidate_chain(collection_name)
        return {"message": f"Ingested {len(chunks)} chunks from {len(documents)} documents."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/chat")
def chat(body: QuestionRequest):
    if not body.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    try:
        docs_dir, _registry_path, collection_name = get_user_context(body.userId)
        _chain, _retriever = get_chain_and_retriever(collection_name)
        result = stream_ask(body.question, _chain, _retriever, docs_dir, collection_name)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


    sources = []
    seen_sources = set()

    for doc in result["source_docs"]:
        file_path = doc.metadata.get("source", "unknown")
        page = doc.metadata.get("page", None)
        source_key = (file_path, page)
        if source_key in seen_sources:
            continue
        seen_sources.add(source_key)
        sources.append({
            "path": file_path,
            "page": page,
        })

    # for streaming the response currently now working in the fast api docs
    def token_generator():
        for chunk in result["stream"]:
            yield chunk
        yield f"\n\n__sources__:{json.dumps(sources)}"

    return StreamingResponse(token_generator(), media_type="text/plain")


@app.post("/upload")
async def upload(file: UploadFile = File(...), userId: str = Form(...)):
    allowed = {".txt", ".pdf", ".docx", ".doc", ".md", ".csv"}
    suffix = "." + file.filename.split(".")[-1].lower()
    if suffix not in allowed:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {suffix}")

    docs_dir, _registry_path, _collection_name = get_user_context(userId)
    docs_dir.mkdir(parents=True, exist_ok=True)
    dest = docs_dir / file.filename
    content = await file.read()
    dest.write_bytes(content)
    return {"message": f"Uploaded {file.filename}. Run /ingest to process it."}


@app.delete("/files/{file_name}")
def delete_file(file_name: str, userId: str):
    docs_dir, registry_path, collection_name = get_user_context(userId)
    file_path = docs_dir / file_name
    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"File not found: {file_name}")
    try:
        chunks_removed = delete_document(file_name, collection_name)
        remove_from_registry(file_name, registry_path)
        file_path.unlink()
        invalidate_chain(collection_name)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    return {"message": f"Deleted '{file_name}' ({chunks_removed} chunks removed)"}


@app.get("/files")
def list_files(userId: str):
    allowed = {".txt", ".pdf", ".docx", ".doc", ".md", ".csv"}
    docs_dir, registry_path, _collection_name = get_user_context(userId)
    registry = load_registry(registry_path)
    files = []
    if docs_dir.exists():
        for f in docs_dir.iterdir():
            if f.is_file() and f.suffix.lower() in allowed:
                files.append({
                    "name": f.name,
                    "ingested": f.name in registry,
                    "size": f.stat().st_size,
                })
    return {"files": sorted(files, key=lambda x: x["name"])}
