from app.core.errors import AppError

MOCK_SERVICE_NOTE = "AI analysis is not implemented yet. No fabricated AI output is returned."

def analysis_pending(policy_id: str) -> None:
    raise AppError(501, "AI_NOT_CONFIGURED", f"{MOCK_SERVICE_NOTE} Configure the Gemini integration before analyzing policy {policy_id}.")

def comparison_pending() -> None:
    raise AppError(501, "AI_NOT_CONFIGURED", f"{MOCK_SERVICE_NOTE} Policy comparison is unavailable until Gemini integration is added.")

def chat_pending() -> None:
    raise AppError(501, "AI_NOT_CONFIGURED", f"{MOCK_SERVICE_NOTE} The policy chatbot is unavailable until Gemini and RAG are added.")

def report_pending() -> None:
    raise AppError(501, "REPORT_NOT_CONFIGURED", "Report generation requires completed analysis data and is not enabled yet.")
