from pydantic import BaseModel, Field

class PolicyIdPath(BaseModel):
    policy_id: str = Field(min_length=1, max_length=100)
