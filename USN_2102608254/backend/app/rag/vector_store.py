import logging
from functools import lru_cache
from pathlib import Path

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.core.config import get_settings
from app.core.errors import AppError
from app.document_intelligence.models import DocumentPage
from app.rag.models import RetrievedChunk

logger = logging.getLogger(__name__)

@lru_cache
def get_embeddings():
    settings = get_settings()
    if not settings.gemini_api_key:
        raise AppError(503, "GEMINI_NOT_CONFIGURED", "GEMINI_API_KEY is required for embeddings.")
    try:
        from langchain_google_genai import GoogleGenerativeAIEmbeddings
        return GoogleGenerativeAIEmbeddings(model=settings.rag_embedding_model, google_api_key=settings.gemini_api_key)
    except ImportError as exc:
        raise AppError(503, "RAG_DEPENDENCY_MISSING", "Install langchain-google-genai to enable embeddings.") from exc

@lru_cache
def get_vector_store():
    settings = get_settings()
    try:
        from langchain_chroma import Chroma
    except ImportError as exc:
        raise AppError(503, "RAG_DEPENDENCY_MISSING", "Install langchain-chroma and chromadb to enable retrieval.") from exc
    Path(settings.chroma_persist_directory).mkdir(parents=True, exist_ok=True)
    return Chroma(collection_name=settings.chroma_collection_name, embedding_function=get_embeddings(), persist_directory=settings.chroma_persist_directory)

class PolicyVectorStore:
    def __init__(self, store=None, splitter=None):
        self.store = store or get_vector_store()
        self.splitter = splitter or RecursiveCharacterTextSplitter(chunk_size=1200, chunk_overlap=180, separators=["\n\n", "\n", ". ", " "])

    def index_pages(self, document_id: str, pages: list[DocumentPage], owner_id: str | None = None) -> int:
        documents: list[Document] = []
        ids: list[str] = []
        for page in pages:
            if not page.text.strip():
                continue
            metadata = {"document_id": document_id, "page_number": page.page_number, "section": page.section or ""}
            if owner_id:
                metadata["owner_id"] = owner_id
            splits = self.splitter.create_documents([page.text], metadatas=[metadata])
            for index, split in enumerate(splits):
                split.metadata["chunk_id"] = f"{document_id}-p{page.page_number}-c{index}"
                documents.append(split)
                ids.append(split.metadata["chunk_id"])
        if not documents:
            raise AppError(422, "NO_INDEXABLE_TEXT", "No selectable policy text was available for indexing.")
        try:
            self.store.delete(where={"document_id": document_id})
        except Exception:
            logger.debug("No previous Chroma records to delete", exc_info=True)
        self.store.add_documents(documents, ids=ids)
        return len(documents)

    def retrieve(self, document_id: str, question: str, k: int | None = None, owner_id: str | None = None) -> list[RetrievedChunk]:
        settings = get_settings()
        where = {"document_id": document_id}
        if owner_id:
            where = {"$and": [{"document_id": document_id}, {"owner_id": owner_id}]}
        results = self.store.similarity_search_with_relevance_scores(question, k=k or settings.rag_top_k, filter=where)
        return [RetrievedChunk(chunk_id=str(doc.metadata["chunk_id"]), document_id=str(doc.metadata["document_id"]), page_number=int(doc.metadata["page_number"]), section=doc.metadata.get("section") or None, text=doc.page_content, relevance_score=float(score)) for doc, score in results]
