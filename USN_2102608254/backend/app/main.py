from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import ai, analysis, chat, comparison, dashboard, document_intelligence, health, policies, rag, reports
from app.core.config import get_settings
from app.core.errors import AppError, app_error_handler, unhandled_error_handler
from app.core.logging import configure_logging

configure_logging()
settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0", description="InsureAI policy document API with grounded Gemini structured extraction.")
app.add_exception_handler(AppError, app_error_handler)
app.add_exception_handler(Exception, unhandled_error_handler)
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=True, allow_methods=["GET", "POST", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])
app.include_router(health.router)
app.include_router(policies.router)
app.include_router(analysis.router)
app.include_router(comparison.router)
app.include_router(chat.router)
app.include_router(reports.router)
app.include_router(document_intelligence.router)
app.include_router(ai.router)
app.include_router(rag.router)
app.include_router(dashboard.router)

@app.get("/", tags=["system"])
async def root():
    return {"service": settings.app_name, "docs": "/docs", "status": "ok"}
