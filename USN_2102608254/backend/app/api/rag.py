from fastapi import APIRouter, Depends, Query
from starlette.concurrency import run_in_threadpool
from app.core.security import get_current_user
from app.rag.models import RagAnswer
from app.schemas.rag import RagIndexRequest, RagIndexResponse
from app.services.rag_service import RAGService

router = APIRouter(prefix="/api/v1/rag", tags=["RAG"])

@router.post("/index", response_model=RagIndexResponse)
async def index_policy(payload: RagIndexRequest, user: dict = Depends(get_current_user)):
    count = await run_in_threadpool(RAGService().index_policy, payload.document_id, payload.pages, user["id"])
    return RagIndexResponse(document_id=payload.document_id, indexed_chunks=count)

@router.post("/query", response_model=RagAnswer)
async def query_policy(document_id: str = Query(min_length=1, max_length=200), question: str = Query(min_length=2, max_length=2000), user: dict = Depends(get_current_user)):
    return await run_in_threadpool(RAGService().answer_question, document_id, question, None, user["id"])
