from io import BytesIO

from pypdf import PdfReader
import pytest

from app import create_app
from app.services.policy_comparison_service import PolicyComparisonError
from app.services.policy_analysis_service import PolicyAnalysisError
from app.services.report_pdf_service import build_comparison_pdf, build_policy_analysis_pdf
from app.services.supabase_document_service import SupabaseDocumentError

USER_A = "11111111-1111-4111-8111-111111111111"
DOC_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"


def saved_analysis(detail="Room rent is limited to 1% of sum insured per day."):
    return {
        "policy_name": "Atlas Health Plan",
        "policy_type": "Health insurance",
        "sum_insured": "₹5 lakh",
        "coverage_benefits": [{"name": "Hospitalisation", "details": "In-patient care subject to terms.", "source_pages": [2]}],
        "waiting_periods": [{"type": "Pre-existing disease", "duration": "36 months", "details": "As stated in the policy.", "source_pages": [4]}],
        "exclusions": [{"item": "Cosmetic treatment", "details": "Excluded unless medically necessary.", "source_pages": [8]}],
        "limitations_and_sub_limits": [{"item": "Room rent", "limit": "1% per day", "details": detail, "source_pages": [6, 7]}],
        "important_conditions": [{"condition": "Claim notice", "details": "Notify within the period stated in the policy.", "source_pages": [11]}],
        "pre_hospitalisation_coverage": {"status": "specified", "duration": "30 days", "details": "Before admission.", "source_pages": [3]},
        "post_hospitalisation_coverage": {"status": "not_specified", "duration": "", "details": "", "source_pages": []},
    }


def comparison_data(long_text="Room rent limit is 1% of sum insured per day."):
    return {
        "documents": {"left": {"filename": "Plan A.pdf"}, "right": {"filename": "Plan B.pdf"}},
        "sections": [{"title": "Limitations and sub-limits", "rows": [{
            "label": "Room rent",
            "status": "different",
            "left": {"value": long_text, "source_pages": [5]},
            "right": {"value": "2% per day", "source_pages": [7]},
        }]}],
    }


def test_policy_analysis_pdf_generation_includes_fields_and_source_pages():
    content = build_policy_analysis_pdf({"filename": "Plan A.pdf"}, {"analysis_json": saved_analysis()})
    reader = PdfReader(BytesIO(content))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert content.startswith(b"%PDF-")
    assert "Atlas Health Plan" in text
    assert "Waiting periods" in text
    assert "Source pages: 4" in text
    assert "Not specified in extracted policy text" in text


def test_comparison_pdf_handles_long_text_and_page_breaks():
    long_text = "Detailed policy wording about room rent, limits, and reimbursement. " * 600
    content = build_comparison_pdf(comparison_data(long_text))
    reader = PdfReader(BytesIO(content))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert content.startswith(b"%PDF-")
    assert len(reader.pages) > 1
    assert "Plan A.pdf" in text and "Plan B.pdf" in text
    assert "Source pages: 5" in text
    assert "Detailed policy wording" in text


def test_comparison_pdf_includes_policy_names_categories_and_sources():
    comparison = {
        "documents": {"left": {"filename": "Member Plan A.pdf"}, "right": {"filename": "Member Plan B.pdf"}},
        "sections": [
            {"title": "Policy overview", "rows": [{
                "label": "Policy name", "status": "different",
                "left": {"value": "Atlas Silver", "source_pages": []},
                "right": {"value": "Atlas Gold", "source_pages": []},
            }]},
            {"title": "Coverage benefits", "rows": [{
                "label": "Hospitalisation", "status": "different",
                "left": {"value": "In-patient care", "source_pages": [2]},
                "right": {"value": "In-patient and day care", "source_pages": [3]},
            }]},
            {"title": "Waiting periods", "rows": [{
                "label": "Pre-existing disease", "status": "same",
                "left": {"value": "36 months", "source_pages": [4]},
                "right": {"value": "36 months", "source_pages": [5]},
            }]},
            {"title": "Exclusions", "rows": [{
                "label": "Cosmetic treatment", "status": "same",
                "left": {"value": "Excluded", "source_pages": [8]},
                "right": {"value": "Excluded", "source_pages": [9]},
            }]},
            {"title": "Limitations and sub-limits", "rows": [{
                "label": "Room rent", "status": "different",
                "left": {"value": "1% per day", "source_pages": [6]},
                "right": {"value": "2% per day", "source_pages": [7]},
            }]},
        ],
    }

    reader = PdfReader(BytesIO(build_comparison_pdf(comparison)))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)

    for expected in (
        "Member Plan A.pdf", "Member Plan B.pdf", "Atlas Silver", "Atlas Gold",
        "Coverage benefits", "In-patient care", "Waiting periods", "36 months",
        "Exclusions", "Cosmetic treatment", "Limitations and sub-limits",
        "1% per day", "2% per day", "Source pages: 2", "Source pages: 7",
    ):
        assert expected in text


def test_long_policy_analysis_content_flows_across_pages():
    long_text = "This is a lengthy limitation description with its conditions and exceptions. " * 800
    content = build_policy_analysis_pdf({"filename": "Plan A.pdf"}, {"analysis_json": saved_analysis(long_text)})
    reader = PdfReader(BytesIO(content))
    assert len(reader.pages) > 1
    assert "lengthy limitation description" in "\n".join(page.extract_text() or "" for page in reader.pages)


def authenticated_app():
    app = create_app({"TESTING": True})
    app.extensions["supabase_jwt_verifier"] = type("Verifier", (), {"verify": lambda self, token: USER_A})()
    return app


def test_report_routes_require_authentication():
    app = create_app({"TESTING": True})
    client = app.test_client()
    assert client.post("/api/reports/policy-analysis", json={"document_id": DOC_A}).status_code == 401
    assert client.post("/api/reports/comparison", json={"document_ids": [DOC_A, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]}).status_code == 401


def test_policy_analysis_download_returns_authenticated_pdf_attachment():
    app = authenticated_app()

    class FakeService:
        documents = type("Documents", (), {"get_document": lambda self, document_id: {"id": document_id, "filename": "Plan A.pdf"}})()

        def get_latest_analysis(self, document_id):
            assert document_id == DOC_A
            return {"analysis_json": saved_analysis()}

    app.extensions["policy_analysis_service_factory"] = lambda user_id, _token: FakeService() if user_id == USER_A else None
    response = app.test_client().post(
        "/api/reports/policy-analysis",
        json={"document_id": DOC_A},
        headers={"Authorization": "Bearer verified-token"},
    )
    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    assert response.headers["Content-Disposition"].endswith(".pdf")
    assert response.data.startswith(b"%PDF-")
    assert "no-store" in response.headers["Cache-Control"]


def test_comparison_download_returns_pdf_for_authenticated_owned_documents():
    app = authenticated_app()
    expected = comparison_data()

    class FakeService:
        def compare_documents(self, document_ids):
            assert document_ids == [DOC_A, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]
            return expected

    app.extensions["policy_comparison_service_factory"] = lambda user_id, _token: FakeService() if user_id == USER_A else None
    response = app.test_client().post(
        "/api/reports/comparison",
        json={"document_ids": [DOC_A, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]},
        headers={"Authorization": "Bearer verified-token"},
    )
    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    assert response.data.startswith(b"%PDF-")


@pytest.mark.parametrize("failure, expected_status, expected_code", [
    (PolicyAnalysisError("analysis_required", "Analyze first.", 409), 409, "analysis_required"),
    (SupabaseDocumentError("document_not_found", "Document not found.", 404), 404, "document_not_found"),
])
def test_policy_analysis_report_returns_safe_missing_or_unauthorized_error(failure, expected_status, expected_code):
    app = authenticated_app()

    class FakeService:
        def get_latest_analysis(self, _document_id):
            if isinstance(failure, PolicyAnalysisError):
                return None
            raise failure

    app.extensions["policy_analysis_service_factory"] = lambda _user_id, _token: FakeService()
    response = app.test_client().post(
        "/api/reports/policy-analysis",
        json={"document_id": DOC_A},
        headers={"Authorization": "Bearer verified-token"},
    )
    assert response.status_code == expected_status
    assert response.get_json()["error"]["code"] == expected_code
