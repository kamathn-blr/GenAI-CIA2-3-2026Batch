import io
import json
from pathlib import Path

import pytest
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app import create_app

@pytest.fixture()
def app(tmp_path):
    app = create_app(
        {
            "TESTING": True,
            "CORS_ORIGINS": ["http://localhost:5173"],
            "DOCUMENT_STORAGE_PATH": tmp_path / "private-documents",
            "MAX_DOCUMENT_SIZE_BYTES": 1024 * 1024,
            "LOCAL_DOCUMENT_TEST_MODE": True,
        }
    )
    app.extensions['supabase_jwt_verifier'] = type('TestVerifier', (), {'verify': lambda self, token: '11111111-1111-4111-8111-111111111111'})()
    return app


@pytest.fixture()
def client(app):
    return app.test_client()


def create_pdf(page_texts=None, password=None):
    writer = PdfWriter()
    for page_text in page_texts or []:
        page = writer.add_blank_page(width=300, height=300)
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        fonts = DictionaryObject({NameObject("/F1"): font})
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): fonts}
        )
        content = DecodedStreamObject()
        content.set_data(
            f"BT /F1 12 Tf 20 250 Td ({page_text}) Tj ET".encode("ascii")
        )
        page[NameObject("/Contents")] = writer._add_object(content)
    if password:
        writer.encrypt(password)
    stream = io.BytesIO()
    writer.write(stream)
    return stream.getvalue()


def upload(client, content, filename="policy.pdf", content_type="application/pdf"):
    return client.post(
        "/api/documents",
        data={"file": (io.BytesIO(content), filename, content_type)},
        content_type="multipart/form-data",
        headers={"Authorization": "Bearer test-token"},
    )


def test_valid_pdf_upload_returns_metadata_without_text(client):
    response = upload(client, create_pdf(["Policy page one"]))

    assert response.status_code == 201
    body = response.get_json()["data"]["document"]
    assert body["filename"] == "policy.pdf"
    assert body["page_count"] == 1
    assert body["pages_with_text"] == 1
    assert body["extraction_status"] == "extracted"
    assert "Policy page one" not in response.get_data(as_text=True)


def test_invalid_extension_is_rejected(client):
    response = upload(client, b"not a pdf", filename="policy.txt", content_type="text/plain")

    assert response.status_code == 415
    assert response.get_json()["error"]["code"] == "invalid_file_extension"


def test_invalid_mime_type_is_rejected(client):
    response = upload(
        client,
        create_pdf(["Policy text"]),
        filename="policy.pdf",
        content_type="application/octet-stream",
    )

    assert response.status_code == 415
    assert response.get_json()["error"]["code"] == "invalid_mime_type"


def test_invalid_pdf_signature_is_rejected(client):
    response = upload(client, b"not a PDF document", filename="policy.pdf")

    assert response.status_code == 422
    assert response.get_json()["error"]["code"] == "invalid_pdf_signature"


def test_invalid_pdf_content_is_rejected(client):
    response = upload(client, b"%PDF-1.7\nnot a valid PDF body", filename="policy.pdf")

    assert response.status_code == 422
    assert response.get_json()["error"]["code"] == "unreadable_pdf"


def test_oversized_upload_is_rejected(tmp_path):
    app = create_app(
        {
            "TESTING": True,
            "DOCUMENT_STORAGE_PATH": tmp_path / "private-documents",
            "MAX_DOCUMENT_SIZE_BYTES": 64,
            "LOCAL_DOCUMENT_TEST_MODE": True,
        }
    )
    app.extensions["supabase_jwt_verifier"] = type("TestVerifier", (), {"verify": lambda self, token: "11111111-1111-4111-8111-111111111111"})()
    response = upload(app.test_client(), create_pdf(["This PDF is larger than the test limit"]))

    assert response.status_code == 413
    assert response.get_json()["error"]["code"] == "file_too_large"


def test_multi_page_text_is_stored_with_one_based_page_numbers(client, app):
    response = upload(client, create_pdf(["Policy page one", "Policy page two"]))

    assert response.status_code == 201
    metadata = response.get_json()["data"]["document"]
    assert metadata["page_count"] == 2
    assert metadata["pages_with_text"] == 2

    storage_dir = Path(app.config["DOCUMENT_STORAGE_PATH"]) / metadata["id"]
    extracted = json.loads((storage_dir / "extracted_text.json").read_text(encoding="utf-8"))
    assert [page["page_number"] for page in extracted["pages"]] == [1, 2]
    assert "Policy page one" in extracted["pages"][0]["text"]
    assert "Policy page two" in extracted["pages"][1]["text"]


def test_zero_byte_upload_is_reported_as_empty(client):
    response = upload(client, b"")

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "empty_file"


def test_pdf_without_pages_is_reported_as_empty(client):
    response = upload(client, create_pdf())

    assert response.status_code == 201
    metadata = response.get_json()["data"]["document"]
    assert metadata["page_count"] == 0
    assert metadata["extraction_status"] == "empty"


def test_encrypted_pdf_is_stored_with_clear_status(client):
    response = upload(client, create_pdf(["Private text"], password="test-password"))

    assert response.status_code == 201
    metadata = response.get_json()["data"]["document"]
    assert metadata["extraction_status"] == "encrypted"
    assert "password-protected" in metadata["extraction_message"]
    assert "Private text" not in response.get_data(as_text=True)


def test_scanned_or_textless_pdf_is_marked_as_needing_ocr(client):
    response = upload(client, create_pdf([""]))

    assert response.status_code == 201
    metadata = response.get_json()["data"]["document"]
    assert metadata["extraction_status"] == "needs_ocr"
    assert "OCR is not enabled" in metadata["extraction_message"]


def test_document_list_and_detail_return_metadata_only(client):
    created = upload(client, create_pdf(["Sensitive extracted text"]))
    metadata = created.get_json()["data"]["document"]

    listing = client.get("/api/documents", headers={"Authorization": "Bearer test-token"})
    detail = client.get(f"/api/documents/{metadata['id']}", headers={"Authorization": "Bearer test-token"})

    assert listing.status_code == 200
    assert listing.get_json()["data"]["count"] == 1
    assert listing.get_json()["data"]["documents"][0]["id"] == metadata["id"]
    assert detail.status_code == 200
    assert detail.get_json()["data"]["document"]["filename"] == "policy.pdf"
    assert "Sensitive extracted text" not in listing.get_data(as_text=True)
    assert "Sensitive extracted text" not in detail.get_data(as_text=True)


def test_history_returns_uploaded_document_and_analysis_status(client):
    created = upload(client, create_pdf(["History policy text"]), filename="history-policy.pdf")
    document = created.get_json()["data"]["document"]

    response = client.get("/api/documents/history", headers={"Authorization": "Bearer test-token"})

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["count"] == 1
    assert body["history"] == [{
        **document,
        "analysis": None,
        "analysis_status": "not_analyzed",
    }]


def test_history_returns_empty_list_when_user_has_no_documents(client):
    response = client.get("/api/documents/history", headers={"Authorization": "Bearer test-token"})

    assert response.status_code == 200
    assert response.get_json()["data"] == {"history": [], "count": 0}


def test_delete_removes_pdf_and_extracted_text(client, app):
    created = upload(client, create_pdf(["Delete this text"]))
    document_id = created.get_json()["data"]["document"]["id"]
    document_dir = Path(app.config["DOCUMENT_STORAGE_PATH"]) / document_id
    assert (document_dir / "extracted_text.json").is_file()

    response = client.delete(f"/api/documents/{document_id}", headers={"Authorization": "Bearer test-token"})

    assert response.status_code == 200
    assert response.get_json()["data"] == {"id": document_id, "deleted": True}
    assert not document_dir.exists()
    assert client.get(f"/api/documents/{document_id}", headers={"Authorization": "Bearer test-token"}).status_code == 404


def test_unsafe_filename_is_sanitized_and_stored_under_generated_id(client, app):
    response = upload(
        client,
        create_pdf(["Safe storage"]),
        filename="../../private report.pdf",
    )

    assert response.status_code == 201
    metadata = response.get_json()["data"]["document"]
    assert metadata["filename"] == "private_report.pdf"
    storage_root = Path(app.config["DOCUMENT_STORAGE_PATH"]).resolve()
    document_dir = (storage_root / metadata["id"]).resolve()
    assert document_dir.parent == storage_root
    assert (document_dir / f"{metadata['id']}.pdf").is_file()


def test_page_extraction_failure_is_reported_without_private_text(client, monkeypatch):
    class BrokenPage:
        def extract_text(self):
            raise RuntimeError("private parser detail")

    class BrokenReader:
        is_encrypted = False
        pages = [BrokenPage()]

    monkeypatch.setattr(
        "app.services.document_service.PdfReader",
        lambda *_args, **_kwargs: BrokenReader(),
    )
    response = upload(client, create_pdf(["Text not extracted"]))

    assert response.status_code == 201
    metadata = response.get_json()["data"]["document"]
    assert metadata["extraction_status"] == "unreadable"
    assert "private parser detail" not in response.get_data(as_text=True)





