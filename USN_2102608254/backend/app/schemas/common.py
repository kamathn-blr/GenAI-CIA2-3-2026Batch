from datetime import datetime
from pydantic import BaseModel, Field

class ErrorBody(BaseModel):
    code: str
    message: str

class HealthResponse(BaseModel):
    status: str
    service: str

class PolicyUploadResponse(BaseModel):
    policy_id: str
    file_name: str
    status: str
    page_count: int
    text_length: int
    storage_path: str
    uploaded_at: datetime

