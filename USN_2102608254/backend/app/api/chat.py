from fastapi import APIRouter, Depends
from app.core.security import get_current_user
from starlette.concurrency import run_in_threadpool
from app.rag.models import RagAnswer
from app.schemas.analysis import ChatRequest
from app.services.rag_service import RAGService

router = APIRouter(prefix="/api/v1/chat", tags=["chat"])

@router.post("/messages", response_model=RagAnswer)
async def ask_question(payload: ChatRequest, user: dict = Depends(get_current_user)):
    return await run_in_threadpool(RAGService().answer_question, payload.policy_id, payload.question, None, user["id"])
