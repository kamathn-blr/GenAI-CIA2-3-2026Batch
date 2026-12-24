from conftest import logged_client
from io import BytesIO
import subprocess

from PIL import Image
import pytest
from pypdf import PdfReader, PdfWriter
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from frontend_app import app
from services import pdf_service, pdf_worker
from services.pdf_service import MAX_PDF_BYTES


def make_pdf(mode="text"):
    stream = BytesIO()
    c = canvas.Canvas(stream)
    if mode == "text":
        c.drawString(72, 720, "Coverage details")
        c.showPage()
        c.drawString(72, 720, "Waiting period")
    elif mode == "scan":
        c.drawImage(ImageReader(Image.new("RGB", (40, 40), "white")), 72, 600, 100, 100)
    elif mode == "mixed":
        c.drawString(72, 720, "Coverage details")
        c.showPage()
        c.drawImage(ImageReader(Image.new("RGB", (40, 40), "white")), 72, 600, 100, 100)
    elif mode == "blank":
        c.showPage()
    c.save()
    return stream.getvalue()


def upload(data, name="policy.pdf"):
    return logged_client(app).post("/api/pdf/extract", data={"file": (BytesIO(data), name)})


def test_page_aware_extraction():
    response = upload(make_pdf())
    assert response.status_code == 200
    data = response.json["data"]
    assert data["page_count"] == 2
    assert data["pages"][0] == {"page": 1, "text": "Coverage details"}
    assert data["pages"][1] == {"page": 2, "text": "Waiting period"}
    assert data["character_count"] > 0


def test_invalid_uploads():
    assert logged_client(app).post("/api/pdf/extract").status_code == 400
    for data, name in [(b"", "empty.pdf"), (b"hello", "fake.pdf"), (make_pdf(), "policy.txt")]:
        assert upload(data, name).status_code == 400
    assert upload(b"%PDF-1.4\nbroken").status_code == 422
    assert upload(b"x" * (MAX_PDF_BYTES + 1)).status_code == 413


def test_scanned_and_blank():
    for mode in ("scan", "mixed", "blank"):
        response = upload(make_pdf(mode))
        assert response.status_code == 422
        assert "text" in response.json["message"].lower() or "ocr" in response.json["message"].lower()


def test_password_protected():
    writer = PdfWriter()
    writer.append(PdfReader(BytesIO(make_pdf())))
    writer.encrypt("test-password")
    encrypted = BytesIO()
    writer.write(encrypted)
    response = upload(encrypted.getvalue())
    assert response.status_code == 422
    assert "password" in response.json["message"].lower()


def test_page_count_limit_is_enforced_in_isolated_parser():
    writer = PdfWriter()
    for _ in range(301):
        writer.add_blank_page(width=100, height=100)
    stream = BytesIO()
    writer.write(stream)
    response = upload(stream.getvalue())
    assert response.status_code == 422
    assert "300-page" in response.json["message"]


def test_extracted_text_limit_is_enforced(monkeypatch):
    class Page:
        images = []

        def extract_text(self):
            return "x" * (pdf_worker.MAX_TEXT_CHARS + 1)

    class Reader:
        is_encrypted = False
        pages = [Page()]

    monkeypatch.setattr(pdf_worker, "PdfReader", lambda *_args, **_kwargs: Reader())
    with pytest.raises(pdf_worker.WorkerPDFError, match="processing limit"):
        pdf_worker.parse_document(b"%PDF-test", "large-text.pdf")


def test_parser_timeout_kills_and_reaps_child(monkeypatch):
    class StalledProcess:
        pid = 1234
        returncode = None
        killed = False
        calls = 0

        def communicate(self, _payload=None, timeout=None):
            self.calls += 1
            if self.calls == 1:
                raise subprocess.TimeoutExpired("pdf-worker", timeout)
            return b"", None

        def kill(self):
            self.killed = True

    child = StalledProcess()
    monkeypatch.setattr(pdf_service.subprocess, "Popen", lambda *_args, **_kwargs: child)
    monkeypatch.setattr(pdf_service.os, "name", "nt")
    monkeypatch.setattr(pdf_service, "_job_object_for_process", lambda *_args: None)
    with pytest.raises(pdf_service.PDFError, match="time limit") as error:
        pdf_service._run_parser(b"%PDF-test", "slow.pdf")
    assert error.value.status == 422
    assert child.killed
    assert child.calls == 2


def test_windows_memory_limit_failure_fails_closed(monkeypatch):
    class Child:
        pid = 1234
        killed = False

        def kill(self):
            self.killed = True

        def communicate(self, *_args, **_kwargs):
            return b"", None

    child = Child()
    captured = {}

    def fake_popen(*_args, **kwargs):
        captured.update(kwargs)
        return child

    monkeypatch.setenv("GEMINI_API_KEY", "never-forward-this-test-value")
    monkeypatch.setattr(pdf_service.subprocess, "Popen", fake_popen)
    monkeypatch.setattr(pdf_service.os, "name", "nt")
    monkeypatch.setattr(pdf_service, "_job_object_for_process",
                        lambda *_args: (_ for _ in ()).throw(OSError("policy")))
    with pytest.raises(pdf_service.PDFError, match="could not enforce") as error:
        pdf_service._run_parser(b"%PDF-test", "policy.pdf")
    assert error.value.status == 503
    assert child.killed
    assert "GEMINI_API_KEY" not in captured["env"]


def test_concurrent_pdf_parser_limit_returns_retry_after():
    for _ in range(pdf_service.MAX_CONCURRENT_PARSERS):
        assert pdf_service._parser_slots.acquire(blocking=False)
    try:
        response = upload(make_pdf())
        assert response.status_code == 503
        assert response.headers["Retry-After"] == "5"
    finally:
        for _ in range(pdf_service.MAX_CONCURRENT_PARSERS):
            pdf_service._parser_slots.release()


def test_concurrent_upload_limit_rejects_before_multipart_parsing():
    semaphore = app.extensions["pdf_upload_semaphore"]
    for _ in range(pdf_service.MAX_CONCURRENT_PARSERS):
        assert semaphore.acquire(blocking=False)
    try:
        response = upload(make_pdf())
        assert response.status_code == 503
        assert response.headers["Retry-After"] == "5"
        assert "busy" in response.json["message"].lower()
    finally:
        for _ in range(pdf_service.MAX_CONCURRENT_PARSERS):
            semaphore.release()
