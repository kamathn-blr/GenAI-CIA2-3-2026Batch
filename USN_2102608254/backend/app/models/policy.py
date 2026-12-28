from datetime import datetime
from pydantic import BaseModel

class PolicyRecord(BaseModel):
    id: str
    user_id: str
    file_name: str
    storage_path: str
    status: str
    page_count: int
    created_at: datetime
