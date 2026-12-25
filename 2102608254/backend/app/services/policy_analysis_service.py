from __future__ import annotations

from typing import Any
from app.services.gemini_analysis_service import GeminiPolicyAnalyzer, _log_stage
from app.services.supabase_document_service import SupabaseDocumentError, SupabaseDocumentService


class PolicyAnalysisError(Exception):
    def __init__(self, code: str, message: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class SupabasePolicyAnalysisService:
    public_fields = "id,document_id,model_name,analysis_json,created_at"
    max_policy_text_characters = 400_000

    def __init__(
        self,
        user_id: str,
        access_token: str,
        document_service: SupabaseDocumentService | None = None,
        analyzer: GeminiPolicyAnalyzer | None = None,
    ) -> None:
        self.documents = document_service or SupabaseDocumentService(user_id, access_token)
        self.user_id = self.documents.user_id
        self.client = self.documents.client
        from flask import current_app

        self.model = current_app.config.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
        self.analyzer = analyzer or GeminiPolicyAnalyzer(
            current_app.config.get("GEMINI_API_KEY", ""),
            self.model,
            timeout_seconds=int(current_app.config.get("GEMINI_TIMEOUT_SECONDS", 45)),
        )

    def analyze_document(self, document_id: str) -> dict[str, Any]:
        document, pages = self.documents.get_extracted_pages(document_id)
        _log_stage("document_text_retrieved", http_status=200)
        if document.get("extraction_status") not in {"extracted", "partial"}:
            raise PolicyAnalysisError(
                "document_not_analyzable",
                "This PDF has no usable extracted text. Upload a text-based PDF or enable OCR before analysis.",
                422,
            )

        page_texts = [
            f"[Page {page['page_number']}]\n{page.get('extracted_text', '').strip()}"
            for page in pages
            if page.get("extracted_text", "").strip()
        ]
        if not page_texts:
            raise PolicyAnalysisError("no_extracted_text", "No extracted policy text is available for analysis.", 422)
        page_text = "\n\n".join(page_texts)
        if len(page_text) > self.max_policy_text_characters:
            raise PolicyAnalysisError(
                "policy_text_too_large",
                "This policy contains too much extracted text for one analysis request.",
                413,
            )

        analysis = self.analyzer.analyze(page_text)
        available_pages = {
            page["page_number"]
            for page in pages
            if page.get("extracted_text", "").strip()
        }
        if not self._source_pages_are_valid(analysis, available_pages):
            raise PolicyAnalysisError(
                "invalid_source_page_reference",
                "Gemini returned source page references that do not match the extracted PDF pages. Try again.",
                502,
            )
        row = {
            "document_id": document["id"],
            "owner_id": self.user_id,
            "model_name": self.model,
            "analysis_json": analysis,
        }
        try:
            inserted = self.client.request(
                "POST",
                f"/rest/v1/policy_analyses?select={self.public_fields}",
                row,
                prefer="return=representation",
            )
        except SupabaseDocumentError as error:
            _log_stage("database_save_failed", error.code, error.upstream_status or error.status_code)
            raise
        if not inserted or not isinstance(inserted, list):
            _log_stage("database_save_failed", "analysis_save_failed", 502)
            raise PolicyAnalysisError("analysis_save_failed", "The analysis was generated but could not be saved.", 502)
        _log_stage("database_save_completed", http_status=201)
        return self._public_record(inserted[0])

    @staticmethod
    def _source_pages_are_valid(analysis: dict[str, Any], available_pages: set[int]) -> bool:
        collections = (
            "coverage_benefits",
            "waiting_periods",
            "exclusions",
            "limitations_and_sub_limits",
            "important_conditions",
        )
        entries = [entry for key in collections for entry in analysis[key]]
        entries.extend((analysis["pre_hospitalisation_coverage"], analysis["post_hospitalisation_coverage"]))
        return all(set(entry["source_pages"]).issubset(available_pages) for entry in entries)

    def get_latest_analysis(self, document_id: str) -> dict[str, Any] | None:
        document = self.documents.get_document(document_id)
        rows = self.client.request(
            "GET",
            "/rest/v1/policy_analyses?"
            f"select={self.public_fields}"
            f"&document_id=eq.{document['id']}"
            f"&owner_id=eq.{self.user_id}"
            "&order=created_at.desc&limit=1",
        )
        if not rows:
            return None
        return self._public_record(rows[0])

    @staticmethod
    def _public_record(row: dict[str, Any]) -> dict[str, Any]:
        return {field: row.get(field) for field in SupabasePolicyAnalysisService.public_fields.split(",")}
