from __future__ import annotations

import json
import logging
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from flask import current_app
from werkzeug.datastructures import FileStorage

from app.services.document_service import DocumentError, DocumentService


logger = logging.getLogger(__name__)


class SupabaseDocumentError(Exception):
    def __init__(self, code: str, message: str, status_code: int, upstream_status: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.upstream_status = upstream_status


class SupabaseUserClient:
    """Per-request REST client that carries the verified user's access token."""

    def __init__(self, project_url: str, publishable_key: str, access_token: str) -> None:
        self.base_url = project_url.rstrip("/")
        self.publishable_key = publishable_key
        self.access_token = access_token

    def request(
        self,
        method: str,
        path: str,
        body: Any = None,
        content_type: str = "application/json",
        prefer: str | None = None,
    ) -> Any:
        payload = body
        headers = {
            "apikey": self.publishable_key,
            "Authorization": f"Bearer {self.access_token}",
            "Accept": "application/json",
        }
        if isinstance(body, (dict, list)):
            payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = content_type
        elif isinstance(body, bytes):
            headers["Content-Type"] = content_type
        if prefer:
            headers["Prefer"] = prefer

        http_request = urllib.request.Request(
            f"{self.base_url}{path}",
            data=payload,
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(http_request, timeout=30) as response:
                raw = response.read()
        except urllib.error.HTTPError as error:
            if error.code in (401, 403):
                raise SupabaseDocumentError(
                    "access_denied",
                    "Supabase denied this user-scoped operation.",
                    403,
                    error.code,
                ) from None
            if error.code == 404:
                raise SupabaseDocumentError(
                    "not_found",
                    "The requested document was not found.",
                    404,
                    error.code,
                ) from None
            logger.warning("Supabase request failed with HTTP status %s", error.code)
            raise SupabaseDocumentError(
                "supabase_request_failed",
                "The Supabase document service could not complete the request.",
                502,
                error.code,
            ) from None
        except (urllib.error.URLError, TimeoutError, OSError):
            raise SupabaseDocumentError(
                "supabase_unavailable",
                "The Supabase document service is unavailable.",
                503,
            ) from None

        if not raw:
            return None
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise SupabaseDocumentError(
                "supabase_invalid_response",
                "The Supabase document service returned an invalid response.",
                502,
            ) from None


class SupabaseDocumentService:
    public_fields = (
        "id,filename,content_type,size_bytes,uploaded_at,page_count,"
        "pages_with_text,extraction_status,extraction_message"
    )

    def __init__(self, user_id: str, access_token: str) -> None:
        try:
            self.user_id = str(UUID(user_id))
        except (ValueError, TypeError):
            raise SupabaseDocumentError(
                "authentication_failed",
                "The authenticated user ID is invalid.",
                401,
            ) from None

        project_url = current_app.config.get("SUPABASE_URL", "").rstrip("/")
        publishable_key = current_app.config.get("SUPABASE_PUBLISHABLE_KEY", "")
        if not project_url or not publishable_key:
            raise SupabaseDocumentError(
                "supabase_not_configured",
                "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env.",
                503,
            )
        self.bucket = current_app.config["SUPABASE_STORAGE_BUCKET"]
        self.client = SupabaseUserClient(project_url, publishable_key, access_token)

    def _table_path(
        self,
        table: str,
        filters: list[tuple[str, str]] | None = None,
        select: str | None = None,
    ) -> str:
        parameters = []
        if select:
            parameters.append(("select", select))
        elif table == "documents":
            parameters.append(("select", self.public_fields))
        if filters:
            parameters.extend(filters)
        query = urllib.parse.urlencode(parameters)
        return f"/rest/v1/{table}?{query}" if query else f"/rest/v1/{table}"

    def _storage_object_path(self, path: str) -> str:
        bucket = urllib.parse.quote(self.bucket, safe="")
        object_path = urllib.parse.quote(path, safe="/")
        return f"/storage/v1/object/{bucket}/{object_path}"

    def _remove_storage_object(self, path: str) -> None:
        bucket = urllib.parse.quote(self.bucket, safe="")
        self.client.request(
            "DELETE",
            f"/storage/v1/object/{bucket}",
            {"prefixes": [path]},
        )

    def create_document(self, upload: FileStorage) -> dict[str, Any]:
        processor = DocumentService()
        document_id = str(uuid4())
        storage_path = f"{self.user_id}/{document_id}/{document_id}.pdf"
        remote_uploaded = False
        metadata_inserted = False

        try:
            with tempfile.TemporaryDirectory(prefix="policy-document-") as temp_dir:
                pdf_path = Path(temp_dir) / f"{document_id}.pdf"
                size_bytes = processor._copy_and_validate(upload, pdf_path)
                extraction = processor._extract_text(pdf_path)
                pdf_bytes = pdf_path.read_bytes()

                self.client.request(
                    "POST",
                    self._storage_object_path(storage_path),
                    pdf_bytes,
                    content_type="application/pdf",
                )
                remote_uploaded = True

                row = {
                    "id": document_id,
                    "owner_id": self.user_id,
                    "filename": processor._safe_display_filename(upload.filename or "document.pdf"),
                    "content_type": "application/pdf",
                    "size_bytes": size_bytes,
                    "storage_path": storage_path,
                    "page_count": extraction["page_count"],
                    "pages_with_text": extraction["pages_with_text"],
                    "extraction_status": extraction["status"],
                    "extraction_message": extraction["message"],
                }
                inserted = self.client.request(
                    "POST",
                    "/rest/v1/documents?select=" + self.public_fields,
                    row,
                    prefer="return=representation",
                )
                if not inserted:
                    raise SupabaseDocumentError(
                        "document_save_failed",
                        "Document metadata could not be saved.",
                        502,
                    )
                metadata_inserted = True

                page_rows = [
                    {
                        "document_id": document_id,
                        "owner_id": self.user_id,
                        "page_number": page["page_number"],
                        "extracted_text": page["text"],
                    }
                    for page in extraction["pages"]
                ]
                if page_rows:
                    self.client.request("POST", "/rest/v1/document_pages", page_rows)
                return self._public_document(inserted[0])
        except DocumentError as error:
            raise SupabaseDocumentError(error.code, error.message, error.status_code) from None
        except SupabaseDocumentError:
            if metadata_inserted:
                try:
                    self.client.request(
                        "DELETE",
                        self._table_path(
                            "documents",
                            [("id", f"eq.{document_id}"), ("owner_id", f"eq.{self.user_id}")],
                        ),
                    )
                except SupabaseDocumentError:
                    logger.warning("Could not roll back document metadata id %s", document_id)
            if remote_uploaded:
                try:
                    self._remove_storage_object(storage_path)
                except SupabaseDocumentError:
                    logger.warning("Could not roll back private storage object for id %s", document_id)
            raise

    def _public_document(self, row: dict[str, Any]) -> dict[str, Any]:
        return {field: row.get(field) for field in self.public_fields.split(",")}

    def list_documents(self) -> list[dict[str, Any]]:
        rows = self.client.request(
            "GET",
            self._table_path(
                "documents",
                [
                    ("owner_id", f"eq.{self.user_id}"),
                    ("order", "uploaded_at.desc"),
                ],
            ),
        )
        return [self._public_document(row) for row in (rows or [])]

    def list_history(self) -> list[dict[str, Any]]:
        """Return this user's documents with the latest saved analysis, if any."""
        documents = self.list_documents()
        if not documents:
            return []

        analyses = self.client.request(
            "GET",
            self._table_path(
                "policy_analyses",
                [
                    ("owner_id", f"eq.{self.user_id}"),
                    ("order", "created_at.desc"),
                ],
                select="id,document_id,model_name,created_at",
            ),
        ) or []
        latest_by_document = {}
        for analysis in analyses:
            document_id = analysis.get("document_id")
            if document_id and document_id not in latest_by_document:
                latest_by_document[document_id] = {
                    key: analysis.get(key)
                    for key in ("id", "document_id", "model_name", "created_at")
                }

        return [
            {
                **document,
                "analysis": latest_by_document.get(document["id"]),
                "analysis_status": "complete" if document["id"] in latest_by_document else "not_analyzed",
            }
            for document in documents
        ]

    def _get_storage_path(self, document_id: str) -> tuple[str, dict[str, Any]]:
        try:
            normalized_id = str(UUID(document_id))
        except (ValueError, TypeError):
            logger.warning(
                "document_lookup_invalid_id document_id=%s",
                document_id,
            )
            raise SupabaseDocumentError("document_not_found", "Document not found.", 404) from None
        logger.info(
            "document_lookup_started document_id=%s normalized_document_id=%s",
            document_id,
            normalized_id,
        )
        rows = self.client.request(
            "GET",
            self._table_path(
                "documents",
                [
                    ("id", f"eq.{normalized_id}"),
                    ("owner_id", f"eq.{self.user_id}"),
                    ("limit", "1"),
                ],
                select=f"{self.public_fields},storage_path,owner_id",
            ),
        )
        if not rows:
            logger.warning(
                "document_lookup_completed document_id=%s row_found=false owner_match=unknown",
                document_id,
            )
            raise SupabaseDocumentError("document_not_found", "Document not found.", 404)
        owner_matches = rows[0].get("owner_id") == self.user_id
        logger.info(
            "document_lookup_completed document_id=%s returned_document_id=%s row_found=true owner_match=%s",
            normalized_id,
            rows[0].get("id"),
            owner_matches,
        )
        if not owner_matches:
            raise SupabaseDocumentError("document_not_found", "Document not found.", 404)
        return rows[0]["storage_path"], self._public_document(rows[0])

    def get_document(self, document_id: str) -> dict[str, Any]:
        _storage_path, document = self._get_storage_path(document_id)
        return document

    def get_extracted_pages(self, document_id: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        """Return page text only after resolving the document for this user."""
        _storage_path, document = self._get_storage_path(document_id)
        rows = self.client.request(
            "GET",
            self._table_path(
                "document_pages",
                [
                    ("document_id", f"eq.{document['id']}"),
                    ("owner_id", f"eq.{self.user_id}"),
                    ("order", "page_number.asc"),
                ],
                select="page_number,extracted_text",
            ),
        )
        return document, rows or []

    def delete_document(self, document_id: str) -> None:
        storage_path, document = self._get_storage_path(document_id)
        self._remove_storage_object(storage_path)
        self.client.request(
            "DELETE",
            self._table_path(
                "documents",
                [
                    ("id", f"eq.{document['id']}"),
                    ("owner_id", f"eq.{self.user_id}"),
                ],
            ),
        )

