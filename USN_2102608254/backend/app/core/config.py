from functools import lru_cache
from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv()

class Settings(BaseSettings):
    app_name: str = "InsureAI API"
    app_env: str = "development"
    log_level: str = "INFO"
    auth_required: bool = True
    max_pdf_size_mb: int = 25
    allowed_origins: str = "http://localhost:5173"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_storage_bucket: str = "policies"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"
    gemini_timeout_seconds: float = 45.0
    gemini_max_retries: int = 2
    gemini_retry_base_seconds: float = 1.0
    chroma_persist_directory: str = "./chroma_data"
    chroma_collection_name: str = "insureai_policy_chunks"
    rag_embedding_model: str = "models/gemini-embedding-001"
    rag_top_k: int = 5
    rag_min_relevance_score: float = 0.25

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", case_sensitive=False, extra="ignore")

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, value: str) -> str:
        return str(value).strip()

    @property
    def max_pdf_size_bytes(self) -> int:
        return self.max_pdf_size_mb * 1024 * 1024

    @property
    def cors_origins(self) -> list[str]:
        value = self.allowed_origins.strip()
        if value.startswith("["):
            import json
            try:
                parsed = json.loads(value)
                return [str(origin).strip() for origin in parsed if str(origin).strip()]
            except json.JSONDecodeError:
                pass
        return [origin.strip() for origin in value.split(",") if origin.strip()]

@lru_cache
def get_settings() -> Settings:
    return Settings()
