import re
from pathlib import Path

from langchain_community.document_loaders import CSVLoader, Docx2txtLoader, PyPDFLoader, TextLoader
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.documents import Document
from langchain_openai import ChatOpenAI
from pypdf import PdfReader

from .retriever import get_retriever
from .config import COLLECTION_NAME, DOCS_DIR, LLM_MODEL
from .vector_store import get_vector_store

SYSTEM_PROMPT = """You are a helpful document assistant.
Answer using only the provided document context. If the context does not support the answer, say what is missing and ask a brief clarifying question.

If the user asks for a summary, title, overview, key points, or important points, synthesize the answer from the whole context.
If the user asks for code, create practical starter code grounded in the document requirements. State assumptions when the document leaves implementation choices open.
For specific factual questions, answer directly and include the relevant details.

Context:
{context}"""

INTENT_FILE_STATS = "file_stats"
INTENT_OVERVIEW = "overview"
INTENT_CODE_GENERATION = "code_generation"
INTENT_DOCUMENT_QA = "document_qa"


def format_docs(docs):
    formatted = []
    for doc in docs:
        source = doc.metadata.get("source", "unknown")
        page = doc.metadata.get("page", "")
        label = f"Source: {source}" + (f", page {page}" if page != "" else "")
        formatted.append(f"{label}\n{doc.page_content}")
    return "\n\n---\n\n".join(formatted)


def classify_question(question: str) -> str:
    normalized = question.lower().strip()

    file_terms = ("file", "document", "pdf", "text", "uploaded", "ingested")
    stat_terms = (
        "word",
        "words",
        "page",
        "pages",
        "count",
        "many",
        "number",
        "total",
        "size",
    )
    if any(term in normalized for term in file_terms) and any(term in normalized for term in stat_terms):
        return INTENT_FILE_STATS

    code_terms = (
        "code",
        "implement",
        "implementation",
        "program",
        "solve",
        "build",
        "create",
        "class",
        "java",
        "javafx",
    )
    code_actions = ("generate", "write", "solve", "implement", "build", "create", "make")
    if any(term in normalized for term in code_terms) and any(term in normalized for term in code_actions):
        return INTENT_CODE_GENERATION

    overview_terms = (
        "summarize",
        "summarise",
        "summary",
        "overview",
        "summerize",
        "sumarize",
        "title",
        "heading",
        "important",
        "key point",
        "key points",
        "main point",
        "main points",
        "top point",
        "top points",
        "major point",
        "major points",
        "extract",
        "about",
    )
    overview_phrases = (
        "what is this file about",
        "what is this document about",
        "what is the file about",
        "what is the document about",
        "what's this file about",
        "what's this document about",
        "what is this about",
        "what's this about",
        "summarize it",
        "summarise it",
        "summarize this",
        "summarise this",
        "summarize the file",
        "summarise the file",
        "summarize this file",
        "summarise this file",
        "summarize the document",
        "summarise the document",
        "give me an overview",
    )

    if any(term in normalized for term in overview_terms) or any(phrase in normalized for phrase in overview_phrases):
        return INTENT_OVERVIEW

    return INTENT_DOCUMENT_QA


def _load_overview_docs(collection_name: str = COLLECTION_NAME, limit: int = 30) -> list[Document]:
    vector_store = get_vector_store(collection_name)
    result = vector_store.get(include=["documents", "metadatas"])

    texts = result.get("documents") or []
    metadatas = result.get("metadatas") or []
    docs = [
        Document(page_content=text, metadata=metadata or {})
        for text, metadata in zip(texts, metadatas, strict=False)
        if text
    ]
    docs.sort(key=lambda doc: (
        str(doc.metadata.get("source", "")),
        doc.metadata.get("page", 0) or 0,
    ))
    return docs[:limit]


def _source_file_names(collection_name: str = COLLECTION_NAME) -> list[str]:
    vector_store = get_vector_store(collection_name)
    result = vector_store.get(include=["metadatas"])
    metadatas = result.get("metadatas") or []
    names = {
        Path(metadata.get("source", "")).name
        for metadata in metadatas
        if metadata and metadata.get("source")
    }
    return sorted(names)


def _load_file_text(file_path: Path) -> str:
    loaders = {
        ".pdf": PyPDFLoader,
        ".docx": Docx2txtLoader,
        ".doc": Docx2txtLoader,
        ".txt": TextLoader,
        ".md": TextLoader,
        ".csv": CSVLoader,
    }
    loader_class = loaders.get(file_path.suffix.lower())
    if loader_class is None:
        return ""
    docs = loader_class(str(file_path)).load()
    return "\n".join(doc.page_content for doc in docs)


def _count_words(text: str) -> int:
    return len(re.findall(r"\b[\w'-]+\b", text))


def _page_count(file_path: Path) -> int | None:
    if file_path.suffix.lower() != ".pdf":
        return None
    with file_path.open("rb") as file:
        return len(PdfReader(file).pages)


def answer_file_stats(
    question: str,
    docs_dir: Path = DOCS_DIR,
    collection_name: str = COLLECTION_NAME,
) -> dict | None:
    normalized = question.lower()
    wants_words = "word" in normalized
    wants_pages = "page" in normalized
    wants_size = "size" in normalized
    wants_file_count = (
        "how many" in normalized
        and any(term in normalized for term in ("file", "document", "pdf"))
        and not wants_words
        and not wants_pages
    )

    rows = []
    source_docs = []
    for file_name in _source_file_names(collection_name):
        file_path = docs_dir / file_name
        if not file_path.exists():
            continue

        row = {
            "name": file_name,
            "size": file_path.stat().st_size,
            "words": None,
            "pages": None,
        }
        if wants_words:
            row["words"] = _count_words(_load_file_text(file_path))
        if wants_pages:
            row["pages"] = _page_count(file_path)

        rows.append(row)
        source_docs.append(Document(page_content="", metadata={"source": str(file_path)}))

    if not rows:
        return None

    if wants_file_count:
        answer = f"There {'is' if len(rows) == 1 else 'are'} {len(rows)} ingested file{'s' if len(rows) != 1 else ''}."
    elif wants_pages:
        page_rows = [row for row in rows if row["pages"] is not None]
        if not page_rows:
            answer = "I could not determine a page count because none of the ingested files are PDFs."
        elif len(page_rows) == 1:
            row = page_rows[0]
            answer = f"{row['name']} has {row['pages']:,} page{'s' if row['pages'] != 1 else ''}."
        else:
            total = sum(row["pages"] for row in page_rows)
            lines = [f"- {row['name']}: {row['pages']:,} pages" for row in page_rows]
            answer = f"The ingested PDFs have {total:,} pages in total:\n" + "\n".join(lines)
    elif wants_words:
        if len(rows) == 1:
            row = rows[0]
            answer = f"{row['name']} contains about {row['words']:,} words."
        else:
            total = sum(row["words"] or 0 for row in rows)
            lines = [f"- {row['name']}: about {row['words']:,} words" for row in rows]
            answer = f"The ingested files contain about {total:,} words in total:\n" + "\n".join(lines)
    elif wants_size:
        if len(rows) == 1:
            row = rows[0]
            answer = f"{row['name']} is {row['size'] / 1024:.1f} KB."
        else:
            lines = [f"- {row['name']}: {row['size'] / 1024:.1f} KB" for row in rows]
            answer = "File sizes:\n" + "\n".join(lines)
    else:
        answer = f"There {'is' if len(rows) == 1 else 'are'} {len(rows)} ingested file{'s' if len(rows) != 1 else ''}."

    return {
        "answer": answer,
        "source_docs": source_docs,
    }


def get_context_docs(
    question: str,
    retriever,
    intent: str | None = None,
    collection_name: str = COLLECTION_NAME,
) -> list[Document]:
    intent = intent or classify_question(question)
    if intent in (INTENT_OVERVIEW, INTENT_CODE_GENERATION):
        overview_docs = _load_overview_docs(collection_name)
        if overview_docs:
            return overview_docs
    return retriever.invoke(question)


def build_rag_chain(collection_name: str = COLLECTION_NAME):
    retriever = get_retriever(collection_name=collection_name)
    llm = ChatOpenAI(model=LLM_MODEL, temperature=0, timeout=30, max_retries=2)

    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        ("user", "{question}"),
    ])

    chain = prompt | llm | StrOutputParser()
    return chain, retriever


def ask(
    question: str,
    chain,
    retriever,
    docs_dir: Path = DOCS_DIR,
    collection_name: str = COLLECTION_NAME,
) -> dict:
    if not question or not question.strip():
        raise ValueError("Question cannot be empty")

    try:
        intent = classify_question(question)
        if intent == INTENT_FILE_STATS:
            stats = answer_file_stats(question, docs_dir, collection_name)
            if stats:
                return stats

        source_docs = get_context_docs(question, retriever, intent, collection_name)
        answer = chain.invoke({'context': format_docs(source_docs), 'question': question})
    except Exception as e:
        raise RuntimeError(f"Failed to answer question: {e}") from e

    return {
        'answer': answer,
        'source_docs': source_docs,
    }


def stream_ask(
    question: str,
    chain,
    retriever,
    docs_dir: Path = DOCS_DIR,
    collection_name: str = COLLECTION_NAME,
) -> dict:
    if not question or not question.strip():
        raise ValueError("Question cannot be empty")

    try:
        intent = classify_question(question)
        if intent == INTENT_FILE_STATS:
            stats = answer_file_stats(question, docs_dir, collection_name)
            if stats:
                return {
                    "stream": iter([stats["answer"]]),
                    "source_docs": stats["source_docs"],
                }

        source_docs = get_context_docs(question, retriever, intent, collection_name)
    except Exception as e:
        raise RuntimeError(f"Failed to retrieve documents: {e}") from e

    stream = chain.stream({'context': format_docs(source_docs), 'question': question})
    return {
        'stream': stream,
        'source_docs': source_docs,
    }
