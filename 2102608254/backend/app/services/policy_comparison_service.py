from __future__ import annotations

import re
from typing import Any
from uuid import UUID

from app.services.policy_analysis_service import PolicyAnalysisError, SupabasePolicyAnalysisService
from app.services.supabase_document_service import SupabaseDocumentService


class PolicyComparisonError(Exception):
    def __init__(self, code: str, message: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class SupabasePolicyComparisonService:
    analysis_fields = SupabasePolicyAnalysisService.public_fields

    def __init__(
        self,
        user_id: str,
        access_token: str,
        document_service: SupabaseDocumentService | None = None,
    ) -> None:
        self.documents = document_service or SupabaseDocumentService(user_id, access_token)
        self.user_id = self.documents.user_id
        self.client = self.documents.client

    def compare_documents(self, document_ids: Any) -> dict[str, Any]:
        if (
            not isinstance(document_ids, list)
            or len(document_ids) != 2
            or any(not isinstance(value, str) for value in document_ids)
        ):
            raise PolicyComparisonError("invalid_document_selection", "Select exactly two policy documents to compare.", 400)

        try:
            normalized_ids = [str(UUID(value)) for value in document_ids]
        except (ValueError, TypeError):
            raise PolicyComparisonError("invalid_document_selection", "Select two valid policy documents.", 400) from None
        if normalized_ids[0] == normalized_ids[1]:
            raise PolicyComparisonError("same_document_selected", "Choose two different policy documents.", 400)

        documents = [self.documents.get_document(document_id) for document_id in normalized_ids]
        analyses = [self._latest_analysis(document["id"]) for document in documents]
        if any(analysis is None for analysis in analyses):
            raise PolicyComparisonError(
                "analysis_required",
                "Analyze both selected policies before comparing them.",
                409,
            )

        left = analyses[0].get("analysis_json")
        right = analyses[1].get("analysis_json")
        if not isinstance(left, dict) or not isinstance(right, dict):
            raise PolicyAnalysisError("invalid_saved_analysis", "A saved policy analysis could not be read. Analyze it again.", 502)

        return {
            "documents": {
                "left": self._document_summary(documents[0]),
                "right": self._document_summary(documents[1]),
            },
            "sections": self._compare_analyses(left, right),
        }

    def _latest_analysis(self, document_id: str) -> dict[str, Any] | None:
        rows = self.client.request(
            "GET",
            "/rest/v1/policy_analyses?"
            f"select={self.analysis_fields}"
            f"&document_id=eq.{document_id}"
            f"&owner_id=eq.{self.user_id}"
            "&order=created_at.desc&limit=1",
        )
        return rows[0] if isinstance(rows, list) and rows else None

    @staticmethod
    def _document_summary(document: dict[str, Any]) -> dict[str, Any]:
        return {"id": document.get("id"), "filename": document.get("filename", "Policy document")}

    @classmethod
    def _compare_analyses(cls, left: dict[str, Any], right: dict[str, Any]) -> list[dict[str, Any]]:
        sections: list[dict[str, Any]] = []
        overview = []
        for label, key in (("Policy name", "policy_name"), ("Policy type", "policy_type"), ("Sum insured", "sum_insured")):
            overview.append(cls._row(label, cls._scalar_cell(left.get(key)), cls._scalar_cell(right.get(key))))
        sections.append({"title": "Policy overview", "rows": overview})

        for title, key, label_field, detail_fields in (
            ("Coverage benefits", "coverage_benefits", "name", ("details",)),
            ("Waiting periods", "waiting_periods", "type", ("duration", "details")),
            ("Exclusions", "exclusions", "item", ("details",)),
            ("Limitations and sub-limits", "limitations_and_sub_limits", "item", ("limit", "details")),
            ("Important conditions", "important_conditions", "condition", ("details",)),
        ):
            sections.append({
                "title": title,
                "rows": cls._list_rows(left.get(key), right.get(key), label_field, detail_fields),
            })

        waiting_left = cls._pre_existing_entries(left.get("waiting_periods"))
        waiting_right = cls._pre_existing_entries(right.get("waiting_periods"))
        sections.insert(3, {
            "title": "Pre-existing disease conditions",
            "rows": cls._list_rows(waiting_left, waiting_right, "type", ("duration", "details"), empty_label="No pre-existing disease entry found in saved analysis"),
        })

        for title, key in (
            ("Pre-hospitalisation coverage", "pre_hospitalisation_coverage"),
            ("Post-hospitalisation coverage", "post_hospitalisation_coverage"),
        ):
            sections.append({"title": title, "rows": [cls._row(title, cls._hospitalisation_cell(left.get(key)), cls._hospitalisation_cell(right.get(key)))]})
        return sections

    @classmethod
    def _list_rows(
        cls,
        left_items: Any,
        right_items: Any,
        label_field: str,
        detail_fields: tuple[str, ...],
        empty_label: str | None = None,
    ) -> list[dict[str, Any]]:
        left_map = cls._entry_map(left_items, label_field, detail_fields)
        right_map = cls._entry_map(right_items, label_field, detail_fields)
        keys = list(left_map)
        keys.extend(key for key in right_map if key not in left_map)
        if not keys:
            return [cls._row(empty_label or "No entries in either saved analysis", None, None)]
        rows = []
        for key in keys:
            label = left_map[key][0] if key in left_map else right_map[key][0]
            rows.append(cls._row(label, left_map.get(key, (None, None))[1], right_map.get(key, (None, None))[1]))
        return rows

    @classmethod
    def _entry_map(cls, items: Any, label_field: str, detail_fields: tuple[str, ...]) -> dict[str, tuple[str, dict[str, Any]]]:
        result: dict[str, tuple[str, dict[str, Any]]] = {}
        if not isinstance(items, list):
            return result
        for item in items:
            if not isinstance(item, dict):
                continue
            label = cls._text(item.get(label_field))
            key = cls._normalize(label)
            if not key:
                continue
            value_parts = [cls._text(item.get(field)) for field in detail_fields]
            value = " · ".join(part for part in value_parts if part)
            pages = cls._pages(item.get("source_pages"))
            if key in result:
                prior_label, prior_cell = result[key]
                if value and value not in prior_cell["value"].split("\n"):
                    prior_cell["value"] = f"{prior_cell['value']}\n{value}" if prior_cell["value"] else value
                prior_cell["source_pages"] = sorted(set(prior_cell["source_pages"]) | set(pages))
                result[key] = (prior_label, prior_cell)
            else:
                result[key] = (label, {"value": value, "source_pages": pages})
        return result

    @classmethod
    def _pre_existing_entries(cls, items: Any) -> list[dict[str, Any]]:
        if not isinstance(items, list):
            return []
        return [
            item for item in items
            if isinstance(item, dict)
            and re.search(r"pre[\s-]?existing|preexisting", f"{item.get('type', '')} {item.get('details', '')}", re.IGNORECASE)
        ]

    @classmethod
    def _scalar_cell(cls, value: Any) -> dict[str, Any] | None:
        value = cls._text(value)
        return {"value": value, "source_pages": []} if value else None

    @classmethod
    def _hospitalisation_cell(cls, item: Any) -> dict[str, Any] | None:
        if not isinstance(item, dict) or not isinstance(item.get("status"), str):
            return None
        if item["status"] == "not_specified":
            value = "Not specified in extracted policy text"
        else:
            value = " · ".join(part for part in (cls._text(item.get("duration")), cls._text(item.get("details"))) if part)
            if not value:
                value = "Coverage specified; details not stated in saved analysis"
        return {"value": value, "source_pages": cls._pages(item.get("source_pages"))}

    @classmethod
    def _row(cls, label: str, left: dict[str, Any] | None, right: dict[str, Any] | None) -> dict[str, Any]:
        if left is None and right is None:
            status = "missing_both"
        elif left is None:
            status = "missing_left"
        elif right is None:
            status = "missing_right"
        else:
            status = "same" if cls._normalize(left.get("value")) == cls._normalize(right.get("value")) else "different"
        return {"label": label, "left": left, "right": right, "status": status}

    @staticmethod
    def _text(value: Any) -> str:
        return value.strip() if isinstance(value, str) else ""

    @staticmethod
    def _normalize(value: Any) -> str:
        return " ".join(value.casefold().split()) if isinstance(value, str) else ""

    @staticmethod
    def _pages(value: Any) -> list[int]:
        if not isinstance(value, list):
            return []
        return sorted({page for page in value if type(page) is int and page > 0})
