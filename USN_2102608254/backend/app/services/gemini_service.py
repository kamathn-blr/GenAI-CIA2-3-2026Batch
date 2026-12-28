import json
import logging
import random
import time
from typing import TypeVar

from pydantic import BaseModel

from app.core.config import get_settings
from app.core.errors import AppError
from app.document_intelligence.models import DocumentChunk, PolicyExtraction
from app.schemas.ai import ComparisonExplanation, PolicyExplanation, PolicySummary

logger = logging.getLogger(__name__)
ModelT = TypeVar("ModelT", bound=BaseModel)
MISSING_INFORMATION = "Information not found in the uploaded policy."

GROUNDING_RULES = f"""You are an insurance document assistant.
Use only the supplied policy evidence. Do not use general insurance knowledge to fill gaps.
Do not infer that a benefit, waiting period, premium, exclusion, or condition exists.
If the supplied evidence does not contain the answer, use exactly: {MISSING_INFORMATION}
If evidence is contradictory or ambiguous, say that the information is unclear and cite the evidence.
Every policy-specific claim must be supported by supplied text and page numbers.
"""

class GeminiService:
    """Server-side Gemini gateway with bounded retries, timeout, and Pydantic validation."""

    RETRYABLE_CODES = {408, 429, 500, 502, 503, 504, 529}

    def __init__(self):
        settings = get_settings()
        self.api_key = settings.gemini_api_key
        self.model = settings.gemini_model
        self.timeout_seconds = settings.gemini_timeout_seconds
        self.max_retries = max(0, settings.gemini_max_retries)
        self.retry_base_seconds = settings.gemini_retry_base_seconds

    def _client(self):
        if not self.api_key:
            raise AppError(503, "GEMINI_NOT_CONFIGURED", "GEMINI_API_KEY is not configured.")
        try:
            from google import genai
            from google.genai import types
            return genai.Client(api_key=self.api_key, http_options=types.HttpOptions(timeout=int(self.timeout_seconds * 1000), retry_options=types.HttpRetryOptions(attempts=1, http_status_codes=list(self.RETRYABLE_CODES))) )
        except ImportError as exc:
            raise AppError(503, "GEMINI_DEPENDENCY_MISSING", "Install google-genai to enable Gemini.") from exc

    @classmethod
    def _error_code(cls, error: Exception) -> int | None:
        code = getattr(error, "code", None)
        if isinstance(code, int):
            return code
        response = getattr(error, "response", None)
        response_code = getattr(response, "status_code", None)
        return response_code if isinstance(response_code, int) else None

    def generate_structured(self, *, prompt: str, schema: type[ModelT], system_instruction: str = GROUNDING_RULES) -> ModelT:
        client = self._client()
        try:
            from google.genai import types
        except ImportError as exc:
            raise AppError(503, "GEMINI_DEPENDENCY_MISSING", "Install google-genai to enable Gemini.") from exc
        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            try:
                response = client.models.generate_content(
                    model=self.model,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0,
                        max_output_tokens=4096,
                        response_mime_type="application/json",
                        response_schema=schema.model_json_schema(),
                    ),
                )
                if not response.text:
                    raise ValueError("Gemini returned an empty response")
                return schema.model_validate(json.loads(response.text))
            except Exception as exc:
                last_error = exc
                code = self._error_code(exc)
                retryable = code in self.RETRYABLE_CODES or code is None and attempt < self.max_retries
                if not retryable or attempt >= self.max_retries:
                    break
                delay = self.retry_base_seconds * (2 ** attempt) + random.uniform(0, 0.25)
                logger.warning("Gemini request failed (%s); retrying in %.2fs", code or exc.__class__.__name__, delay)
                time.sleep(delay)
        code = self._error_code(last_error) if last_error else None
        if code == 429:
            raise AppError(429, "GEMINI_RATE_LIMITED", "Gemini rate limit reached. Please retry later.") from last_error
        if last_error and isinstance(last_error, (TimeoutError,)):
            raise AppError(504, "GEMINI_TIMEOUT", "Gemini request timed out.") from last_error
        raise AppError(502, "GEMINI_REQUEST_FAILED", "Gemini could not produce validated structured output.") from last_error

    @staticmethod
    def _evidence(chunks: list[DocumentChunk]) -> str:
        return "\n\n".join(f"[pages {','.join(map(str, c.page_numbers))}; section={c.section or 'unknown'}]\n{c.text}" for c in chunks)

    def extract_policy(self, chunks: list[DocumentChunk]) -> PolicyExtraction:
        return self.generate_structured(prompt=f"Extract the requested insurance fields from this evidence.\n\n{self._evidence(chunks)}", schema=PolicyExtraction)

    def summarize_policy(self, chunks: list[DocumentChunk]) -> PolicySummary:
        return self.generate_structured(prompt=f"Create a concise plain-language summary. Cite only pages present in the evidence.\n\n{self._evidence(chunks)}", schema=PolicySummary)

    def explain_policy(self, question: str, chunks: list[DocumentChunk]) -> PolicyExplanation:
        return self.generate_structured(prompt=f"Answer this question using only the policy evidence. Question: {question}\n\n{self._evidence(chunks)}", schema=PolicyExplanation)

    def explain_comparison(self, policy_a: list[DocumentChunk], policy_b: list[DocumentChunk]) -> ComparisonExplanation:
        prompt = f"Compare only the supplied evidence. Do not rank or recommend a policy unless the evidence directly supports the comparison.\n\nPOLICY A:\n{self._evidence(policy_a)}\n\nPOLICY B:\n{self._evidence(policy_b)}"
        return self.generate_structured(prompt=prompt, schema=ComparisonExplanation)
