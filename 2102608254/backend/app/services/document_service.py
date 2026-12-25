from __future__ import annotations

import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from flask import current_app
from pypdf import PdfReader
from werkzeug.datastructures import FileStorage


class DocumentError(Exception):
    def __init__(self, code: str, message: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class DocumentService:
    """Private local storage for single-user development documents.

    This service intentionally has no authentication or ownership checks. Do not
    expose this development-mode API to untrusted networks or use it in production.
    """

    pdf_signature = b"%PDF-"
    copy_chunk_size = 64 * 1024

    @property
    def storage_root(self) -> Path:
        return Path(current_app.config["DOCUMENT_STORAGE_PATH"]).resolve()

    @staticmethod
    def _safe_display_filename(filename: str) -> str:
        basename = filename.replace("\\", "/").rsplit("/", maxsplit=1)[-1]
        stem = basename[:-4] if basename.lower().endswith(".pdf") else basename
        safe_stem = re.sub(r"[^A-Za-z0-9_-]+", "_", stem).strip("._-")
        safe_stem = (safe_stem or "document")[:100]
        return f"{safe_stem}.pdf"

    def create_document(self, upload: FileStorage) -> dict[str, Any]:
        original_filename = upload.filename or ""
        if not original_filename:
            raise DocumentError("missing_filename", "Choose a PDF file to upload.", 400)

        basename = original_filename.replace("\\", "/").rsplit("/", maxsplit=1)[-1]
        if not basename.lower().endswith(".pdf"):
            raise DocumentError(
                "invalid_file_extension",
                "Only files with a .pdf extension are accepted.",
                415,
            )
        if upload.mimetype.lower() != "application/pdf":
            raise DocumentError(
                "invalid_mime_type",
                "The uploaded file must use the application/pdf MIME type.",
                415,
            )

        document_id = str(uuid4())
        document_dir = self.storage_root / document_id
        try:
            document_dir.mkdir(parents=True, exist_ok=False, mode=0o700)
        except OSError as error:
            current_app.logger.error("Could not create private document directory")
            raise DocumentError(
                "storage_unavailable",
                "Private document storage is unavailable.",
                500,
            ) from error

        pdf_path = document_dir / f"{document_id}.pdf"
        partial_path = document_dir / ".upload.part"
        try:
            size_bytes = self._copy_and_validate(upload, partial_path)
            partial_path.replace(pdf_path)
            extraction = self._extract_text(pdf_path)

            metadata = {
                "id": document_id,
                "filename": self._safe_display_filename(original_filename),
                "content_type": "application/pdf",
                "size_bytes": size_bytes,
                "uploaded_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                "page_count": extraction["page_count"],
                "pages_with_text": extraction["pages_with_text"],
                "extraction_status": extraction["status"],
                "extraction_message": extraction["message"],
            }
            self._write_json(document_dir / "metadata.json", metadata)
            self._write_json(
                document_dir / "extracted_text.json",
                {"document_id": document_id, "pages": extraction["pages"]},
            )
            return metadata
        except Exception:
            shutil.rmtree(document_dir, ignore_errors=True)
            raise

    def _copy_and_validate(self, upload: FileStorage, destination: Path) -> int:
        maximum_size = int(current_app.config["MAX_DOCUMENT_SIZE_BYTES"])
        try:
            header = bytearray()
            while len(header) < len(self.pdf_signature):
                chunk = upload.stream.read(len(self.pdf_signature) - len(header))
                if not chunk:
                    break
                header.extend(chunk)

            if not header:
                raise DocumentError("empty_file", "The selected PDF is empty.", 400)
            if bytes(header) != self.pdf_signature:
                raise DocumentError(
                    "invalid_pdf_signature",
                    "The file does not have a valid PDF signature.",
                    422,
                )

            size_bytes = len(header)
            if size_bytes > maximum_size:
                raise DocumentError(
                    "file_too_large",
                    f"The PDF exceeds the {maximum_size}-byte file size limit.",
                    413,
                )

            with destination.open("xb") as output:
                output.write(header)
                while True:
                    chunk = upload.stream.read(self.copy_chunk_size)
                    if not chunk:
                        break
                    size_bytes += len(chunk)
                    if size_bytes > maximum_size:
                        raise DocumentError(
                            "file_too_large",
                            f"The PDF exceeds the {maximum_size}-byte file size limit.",
                            413,
                        )
                    output.write(chunk)
            return size_bytes
        except DocumentError:
            raise
        except OSError as error:
            raise DocumentError(
                "storage_unavailable",
                "The PDF could not be written to private storage.",
                500,
            ) from error

    def _extract_text(self, pdf_path: Path) -> dict[str, Any]:
        try:
            reader = PdfReader(str(pdf_path), strict=False)
            if reader.is_encrypted:
                return {
                    "status": "encrypted",
                    "message": "The PDF is password-protected; text extraction is unavailable.",
                    "page_count": None,
                    "pages_with_text": 0,
                    "pages": [],
                }
            pages = reader.pages
            page_count = len(pages)
        except Exception as error:
            raise DocumentError(
                "unreadable_pdf",
                "The PDF could not be read. Verify that it is a valid, unencrypted PDF.",
                422,
            ) from error

        if page_count == 0:
            return {
                "status": "empty",
                "message": "The PDF contains no pages.",
                "page_count": 0,
                "pages_with_text": 0,
                "pages": [],
            }

        extracted_pages: list[dict[str, Any]] = []
        pages_with_text = 0
        failed_pages = 0
        for page_number, page in enumerate(pages, start=1):
            try:
                text = page.extract_text() or ""
            except Exception:
                text = ""
                failed_pages += 1
            if text.strip():
                pages_with_text += 1
            extracted_pages.append({"page_number": page_number, "text": text})

        if failed_pages == page_count:
            status = "unreadable"
            message = "The PDF opened, but text could not be extracted from its pages."
        elif failed_pages:
            status = "partial"
            message = "Text was extracted from some pages; extraction failed on others."
        elif pages_with_text:
            status = "extracted"
            message = f"Text was extracted from {pages_with_text} page(s)."
        else:
            status = "needs_ocr"
            message = (
                "No selectable text was found. Scanned pages may require OCR; "
                "OCR is not enabled."
            )

        return {
            "status": status,
            "message": message,
            "page_count": page_count,
            "pages_with_text": pages_with_text,
            "pages": extracted_pages,
        }

    @staticmethod
    def _write_json(path: Path, payload: dict[str, Any]) -> None:
        temporary_path = path.with_name(f".{path.name}.{uuid4().hex}.tmp")
        try:
            temporary_path.write_text(
                json.dumps(payload, ensure_ascii=False),
                encoding="utf-8",
            )
            temporary_path.replace(path)
        finally:
            temporary_path.unlink(missing_ok=True)

    def _document_directory(self, document_id: str) -> Path:
        try:
            normalized_id = str(UUID(document_id))
        except (ValueError, AttributeError):
            raise DocumentError("document_not_found", "Document not found.", 404) from None

        root = self.storage_root
        directory = root / normalized_id
        if directory.is_symlink() or not directory.is_dir():
            raise DocumentError("document_not_found", "Document not found.", 404)
        if directory.resolve().parent != root:
            raise DocumentError("document_not_found", "Document not found.", 404)
        return directory

    def get_document(self, document_id: str) -> dict[str, Any]:
        directory = self._document_directory(document_id)
        try:
            return json.loads((directory / "metadata.json").read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            current_app.logger.error("Document metadata is unavailable for id %s", document_id)
            raise DocumentError(
                "document_metadata_unavailable",
                "Document metadata is unavailable.",
                500,
            ) from error

    def list_documents(self) -> list[dict[str, Any]]:
        root = self.storage_root
        if not root.exists():
            return []

        documents = []
        try:
            children = list(root.iterdir())
        except OSError as error:
            raise DocumentError(
                "storage_unavailable",
                "Private document storage is unavailable.",
                500,
            ) from error

        for directory in children:
            if directory.is_symlink() or not directory.is_dir():
                continue
            try:
                UUID(directory.name)
            except ValueError:
                continue
            try:
                metadata = json.loads((directory / "metadata.json").read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                current_app.logger.warning("Skipping document with unreadable metadata id %s", directory.name)
                continue
            documents.append(metadata)

        documents.sort(key=lambda item: item.get("uploaded_at", ""), reverse=True)
        return documents

    def delete_document(self, document_id: str) -> None:
        directory = self._document_directory(document_id)
        try:
            shutil.rmtree(directory)
        except OSError as error:
            current_app.logger.error("Could not delete private document id %s", document_id)
            raise DocumentError(
                "document_delete_failed",
                "The document could not be deleted from private storage.",
                500,
            ) from error
