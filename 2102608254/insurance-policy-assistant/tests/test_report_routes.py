from conftest import logged_client
from io import BytesIO

from pypdf import PdfReader

from routes.policy_record_routes import record_store
import routes.report_routes as report_routes
from frontend_app import app
from services.gemini_service import FIELDS, MISSING
from services.policy_comparison_service import compare_analyses


def _analysis(text="Not mentioned in the uploaded document.", page=None, explanation=""):
    return {field: [{"text": text, "page": page, "explanation": explanation}]
            for field in FIELDS}


def _owned_record(client, payload, record_type):
    with client.session_transaction() as session:
        owner = session.setdefault("policy_record_owner", "test-owner")
    return record_store.create(owner, payload, record_type=record_type)


def test_single_policy_report_download_has_pdf_content_and_required_sections():
    client = logged_client(app)
    excerpt = "The policy covers hospitalisation after a waiting period of 30 days."
    record = _owned_record(client, {
        "filename": "Sample Health Policy.pdf",
        "pages": [{"page": 1, "text": excerpt}],
        "analysis": _analysis(excerpt, 1, "The initial wait is 30 days."),
    }, "analysis")

    response = client.get(f"/api/reports/policy/{record.record_id}.pdf")

    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    assert "attachment" in response.headers["Content-Disposition"]
    assert response.headers["Cache-Control"] == "private, no-store"
    body = "\n".join(page.extract_text() or "" for page in PdfReader(BytesIO(response.data)).pages)
    assert b"%PDF" in response.data[:8]
    assert record.payload["filename"] in body
    assert "PDF page 1" in body
    assert "Waiting periods" in body
    assert "AI-generated explanation" in body
    assert "Disclaimer" in body


def test_single_report_handles_missing_fields_and_long_multipage_content():
    client = logged_client(app)
    excerpts = [f"Coverage clause {index}: " + ("eligible expense subject to policy terms. " * 16)
                for index in range(60)]
    source = "\n".join(excerpts)
    analysis = _analysis()
    analysis["hospitalisation"] = [
        {"text": excerpt, "page": 1, "explanation": "This clause describes a covered expense."}
        for excerpt in excerpts
    ]
    record = _owned_record(client, {
        "filename": "Long policy.pdf", "pages": [{"page": 1, "text": source}],
        "analysis": analysis,
    }, "analysis")

    response = client.get(f"/api/reports/policy/{record.record_id}.pdf")

    assert response.status_code == 200
    reader = PdfReader(BytesIO(response.data))
    body = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert len(reader.pages) >= 2
    assert "Not mentioned in the uploaded document." in body
    assert "Important conditions" in body


def test_report_rejects_invalid_ids_cross_session_and_generic_records():
    client = logged_client(app)
    record = _owned_record(client, {"filename": "x.pdf"}, "generic")
    assert client.get("/api/reports/policy/not-an-id.pdf").status_code == 400
    assert client.get(f"/api/reports/policy/{record.record_id}.pdf").status_code == 422
    assert logged_client(app).get(
        f"/api/reports/policy/{record.record_id}.pdf").status_code == 404


def test_comparison_report_download_contains_required_comparison_sections():
    client = logged_client(app)
    excerpt_a = "Annual premium is 100 dollars."
    excerpt_b = "Annual premium is 150 dollars."
    analysis_a = _analysis()
    analysis_b = _analysis()
    analysis_a["premium"] = [{"text": excerpt_a, "page": 1,
                               "explanation": "Policy A lists a lower premium."}]
    analysis_b["premium"] = [{"text": excerpt_b, "page": 2,
                               "explanation": "Policy B lists a higher premium."}]
    policy_a = {"filename": "Plan A.pdf", "analysis": analysis_a}
    policy_b = {"filename": "Plan B.pdf", "analysis": analysis_b}
    record = _owned_record(client, {
        "policy_a": policy_a, "policy_b": policy_b,
        "comparison": compare_analyses(analysis_a, analysis_b),
    }, "comparison")

    response = client.get(f"/api/reports/comparison/{record.record_id}.pdf")

    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    assert b"%PDF" in response.data[:8]
    body = "\n".join(page.extract_text() or "" for page in PdfReader(BytesIO(response.data)).pages)
    for expected in ("Plan A.pdf", "Plan B.pdf", "Side-by-side comparison",
                     "Important differences", "Missing information",
                     "AI explanations", "PDF page 1", "PDF page 2", "Disclaimer"):
        assert expected in body


def test_report_record_validation_requires_source_quotes_to_match_page():
    client = logged_client(app)
    record = _owned_record(client, {
        "filename": "x.pdf", "pages": [{"page": 1, "text": "Different wording."}],
        "analysis": _analysis("Unverified wording.", 1),
    }, "analysis")
    response = client.get(f"/api/reports/policy/{record.record_id}.pdf")
    assert response.status_code == 422



def test_comparison_report_splits_tall_rows_without_calling_gemini():
    client = logged_client(app)
    analysis_a = _analysis()
    analysis_b = _analysis()
    long_clause = ("This is a long insurance policy clause describing eligible "
                   "hospitalisation expenses and applicable policy conditions. " * 220)
    analysis_a["hospitalisation"] = [
        {"text": long_clause, "page": 1, "explanation": "A long clause for pagination testing."}
    ]
    analysis_b["hospitalisation"] = [
        {"text": "Hospitalisation is covered subject to policy terms.", "page": 1,
         "explanation": "A shorter clause."}
    ]
    policy_a = {"filename": "Long Plan A.pdf", "analysis": analysis_a}
    policy_b = {"filename": "Plan B.pdf", "analysis": analysis_b}
    record = _owned_record(client, {
        "policy_a": policy_a, "policy_b": policy_b,
        "comparison": compare_analyses(analysis_a, analysis_b),
    }, "comparison")

    response = client.get(f"/api/reports/comparison/{record.record_id}.pdf")

    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    reader = PdfReader(BytesIO(response.data))
    assert len(reader.pages) >= 2


def test_report_unexpected_builder_error_returns_safe_json_500(monkeypatch):
    client = logged_client(app)
    record = _owned_record(client, {
        "filename": "Sample Health Policy.pdf",
        "pages": [{"page": 1, "text": "A verified policy clause."}],
        "analysis": _analysis("A verified policy clause.", 1),
    }, "analysis")

    def fail_report(_record):
        raise RuntimeError("sensitive internal detail")

    monkeypatch.setattr(report_routes, "build_single_policy_report", fail_report)
    response = client.get(f"/api/reports/policy/{record.record_id}.pdf")

    assert response.status_code == 500
    assert response.is_json
    assert response.get_json() == {
        "success": False,
        "message": "The PDF report could not be generated. Please try again.",
    }
    assert response.headers["Cache-Control"] == "private, no-store"
    assert b"sensitive internal detail" not in response.data
