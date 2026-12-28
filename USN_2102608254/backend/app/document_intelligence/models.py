from enum import Enum
from pydantic import BaseModel, Field, field_validator

class ExtractionStatus(str, Enum):
    EXPLICITLY_STATED = "explicitly stated"
    NOT_FOUND = "not found"
    UNCLEAR = "unclear"

class EvidenceField(BaseModel):
    value: str | list[str] | None = None
    source_page: int | None = Field(default=None, ge=1)
    supporting_text: str | None = None
    confidence: float = Field(ge=0, le=1)
    status: ExtractionStatus

    @field_validator("supporting_text")
    @classmethod
    def clean_supporting_text(cls, value: str | None) -> str | None:
        return " ".join(value.split()) if value else value

class ScannedPdfReport(BaseModel):
    is_scanned: bool
    ocr_required: bool
    scanned_pages: list[int] = Field(default_factory=list)
    selectable_text_pages: list[int] = Field(default_factory=list)
    message: str

class DocumentPage(BaseModel):
    page_number: int = Field(ge=1)
    text: str
    section: str | None = None

class DocumentChunk(BaseModel):
    chunk_id: str
    page_numbers: list[int] = Field(min_length=1)
    section: str | None = None
    text: str

class PolicyExtraction(BaseModel):
    policy_name: EvidenceField
    insurance_provider: EvidenceField
    policy_type: EvidenceField
    premium: EvidenceField
    sum_insured: EvidenceField
    room_rent_limits: EvidenceField
    hospitalization_coverage: EvidenceField
    pre_existing_disease_waiting_period: EvidenceField
    specific_disease_waiting_periods: EvidenceField
    maternity_coverage: EvidenceField
    exclusions: EvidenceField
    deductibles: EvidenceField
    co_payment: EvidenceField
    claim_conditions: EvidenceField
    renewal_conditions: EvidenceField
    limitations: EvidenceField

class DocumentExtractionResult(BaseModel):
    document_name: str
    page_count: int = Field(ge=1)
    status: str
    scanned_pdf: ScannedPdfReport
    pages: list[DocumentPage]
    chunks: list[DocumentChunk]
    extraction: PolicyExtraction | None = None
