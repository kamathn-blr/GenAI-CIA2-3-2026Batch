from conftest import logged_client
from io import BytesIO

from pypdf import PdfReader
import pytest

from routes.policy_record_routes import record_store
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


def test_comparison_report_splits_tall_rows_without_calling_gemini(monkeypatch):
    from services import gemini_service

    def fail_if_called(*_args, **_kwargs):
        raise AssertionError("Report download must not call Gemini")

    monkeypatch.setattr(gemini_service, "analyze_policy", fail_if_called)
    monkeypatch.setattr(gemini_service, "answer_policy_question", fail_if_called)

    claims = [{"text": "Cashless claims must be intimated 48 hours prior to planned hospitalization and within 24 hours of emergency admission. " * 2,
               "page": 5, "explanation": "Intimation timeline for cashless claims."}] * 3
    renewals = [{"text": "Lifelong renewal is guaranteed subject to timely payment of renewal premium within the 30-day grace period. " * 2,
                 "page": 8, "explanation": "Renewal terms and grace period."}] * 3
    other = [{"text": "This policy is governed by IRDAI regulations and disputes shall be resolved in accordance with the arbitration clause. " * 2,
              "page": 12, "explanation": "Governing law and dispute resolution."}] * 3
    long_exclusions = [
        {"text": f"Exclusion clause {i}: The insurer shall not be liable for any expense incurred in respect of treatment or condition described herein subject to waiting periods and sub-limits. " * 2,
         "page": i + 1, "explanation": "This clause states an exclusion from coverage."}
        for i in range(10)
    ]
    unbroken = "A" * 1000
    analysis_a = _analysis()
    analysis_b = _analysis()
    analysis_a["claims"] = claims
    analysis_a["renewals"] = renewals
    analysis_a["other_conditions"] = other
    analysis_a["exclusions"] = long_exclusions
    analysis_a["sub_limits"] = [{"text": unbroken, "page": 14, "explanation": "Long identifier."}]
    analysis_b["claims"] = claims[:1]
    analysis_b["exclusions"] = long_exclusions[:2]

    client = logged_client(app)
    record = _owned_record(client, {
        "policy_a": {"filename": "HealthPlanA.pdf", "analysis": analysis_a},
        "policy_b": {"filename": "HealthPlanB.pdf", "analysis": analysis_b},
        "comparison": compare_analyses(analysis_a, analysis_b),
    }, "comparison")

    response = client.get(f"/api/reports/comparison/{record.record_id}.pdf")

    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    assert response.headers["Cache-Control"] == "private, no-store"
    assert response.data.startswith(b"%PDF-")
    reader = PdfReader(BytesIO(response.data))
    assert len(reader.pages) >= 3
    body = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "HealthPlanA.pdf" in body
    assert "HealthPlanB.pdf" in body
    assert "Exclusion clause 0:" in body
    assert "Exclusion clause 9:" in body
    assert "Important conditions" in body
    assert "Disclaimer" in body


def test_comparison_report_splits_one_excerpt_larger_than_a_page():
    client = logged_client(app)
    analysis_a, analysis_b = _analysis(), _analysis()
    excerpt = "Start of exclusion. " + "Coverage conditions apply to this expense. " * 1200 + "End of exclusion."
    analysis_a["exclusions"] = [{"text": excerpt, "page": 1, "explanation": ""}]
    record = _owned_record(client, {
        "policy_a": {"filename": "A.pdf", "analysis": analysis_a},
        "policy_b": {"filename": "B.pdf", "analysis": analysis_b},
        "comparison": compare_analyses(analysis_a, analysis_b),
    }, "comparison")

    response = client.get(f"/api/reports/comparison/{record.record_id}.pdf")
    assert response.status_code == 200
    reader = PdfReader(BytesIO(response.data))
    body = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert len(reader.pages) > 3
    assert "Start of exclusion." in body
    assert "End of exclusion." in body
    assert "Disclaimer" in body
    assert all(float(page.mediabox.width) > float(page.mediabox.height) for page in reader.pages)


@pytest.mark.parametrize("report_type,builder_name", [
    ("policy", "build_single_policy_report"),
    ("comparison", "build_comparison_report"),
])
def test_report_unexpected_builder_error_returns_safe_json_500(monkeypatch, caplog, report_type, builder_name):
    from routes import report_routes

    secret_excerpt = "Sensitive policy clause text that must not appear in logs or responses."
    client = logged_client(app)
    record = _owned_record(client, {
        "filename": "PrivatePlan.pdf",
        "pages": [{"page": 1, "text": secret_excerpt}],
        "analysis": _analysis(secret_excerpt, 1),
    }, "analysis")

    def boom(_record):
        raise RuntimeError(secret_excerpt)

    monkeypatch.setattr(report_routes, builder_name, boom)
    with caplog.at_level("ERROR", logger="routes.report_routes"):
        response = client.get(f"/api/reports/{report_type}/{record.record_id}.pdf")

    assert response.status_code == 500
    assert response.is_json
    assert response.json == {"success": False, "message": "The PDF report could not be generated."}
    assert response.headers["Cache-Control"] == "private, no-store"
    assert secret_excerpt not in response.get_data(as_text=True)
    assert secret_excerpt not in caplog.text
    assert record.record_id not in caplog.text
    assert "PrivatePlan.pdf" not in caplog.text
    assert "error_type=RuntimeError" in caplog.text
