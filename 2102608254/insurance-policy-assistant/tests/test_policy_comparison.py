from conftest import logged_client
from io import BytesIO

from reportlab.pdfgen import canvas

from frontend_app import app
from routes import analysis_routes
from services.gemini_service import FIELDS, MISSING
from services.policy_record_store import MAX_RECORD_PAYLOAD_BYTES
from services.policy_comparison_service import compare_analyses


def make_pdf(text="Policy text"):
    stream = BytesIO()
    pdf = canvas.Canvas(stream)
    pdf.drawString(72, 720, text)
    pdf.save()
    return stream.getvalue()


def analysis(**overrides):
    result = {field: [{"text": MISSING, "page": None}] for field in FIELDS}
    result.update(overrides)
    return result


def test_comparison_marks_missing_different_and_requires_review():
    policy_a = analysis(
        premium=[{"text": "Annual premium: $100", "page": 1}],
        room_rent=[{"text": "Room rent limit is $200 per day", "page": 3},
                   {"text": "Suite rooms are excluded", "page": 4}],
        sum_insured=[{"text": "Sum insured $50,000", "page": 1}],
    )
    policy_b = analysis(
        premium=[{"text": "Annual premium: $150", "page": 2}],
        sum_insured=[{"text": MISSING, "page": None}],
    )
    rows = {row["field"]: row for row in compare_analyses(policy_a, policy_b)}
    assert rows["Premium"]["status"] == "Different"
    assert rows["Premium"]["policy_a"][0]["page"] == 1
    assert rows["Premium"]["policy_b"][0]["page"] == 2
    assert rows["Sum insured"]["status"] == "Missing from Policy B"
    assert rows["Room rent limits"]["status"] == "Missing from Policy B"
    assert rows["Ambulance coverage"]["status"] == "Missing from both"
    policy_a["deductibles"] = [{"text": MISSING, "page": None}]
    policy_b["deductibles"] = [{"text": "Deductible is $500", "page": 6}]
    rows = {row["field"]: row for row in compare_analyses(policy_a, policy_b)}
    assert rows["Deductibles"]["status"] == "Missing from Policy A"
    policy_a["deductibles"] = [{"text": MISSING, "page": None}]
    policy_b["deductibles"] = [{"text": "Deductible is $500", "page": 6}]
    rows = {row["field"]: row for row in compare_analyses(policy_a, policy_b)}
    assert rows["Deductibles"]["status"] == "Missing from Policy A"
    policy_b["room_rent"] = [{"text": "Room rent is capped", "page": 5}]
    rows = {row["field"]: row for row in compare_analyses(policy_a, policy_b)}
    assert rows["Room rent limits"]["status"] == "Requires review"


def test_comparison_marks_identical_evidence_similar():
    same = [{"text": "Waiting period is 30 days", "page": 2}]
    rows = compare_analyses(analysis(waiting_periods=same), analysis(waiting_periods=same))
    waiting = next(row for row in rows if row["field"] == "Waiting periods")
    assert waiting["status"] == "Similar"
    assert waiting["policy_a"][0]["page"] == 2


def test_compare_endpoint_saves_owned_comparison(monkeypatch):
    results = iter([
        analysis(premium=[{"text": "Premium is $100 per month", "page": 1}]),
        analysis(premium=[{"text": "Premium is $150 per month", "page": 1}]),
    ])
    monkeypatch.setattr(analysis_routes, "analyze_policy", lambda pages: next(results))
    owner = logged_client(app)
    response = owner.post("/api/compare", data={
        "file": [(BytesIO(make_pdf("Policy A")), "a.pdf"),
                 (BytesIO(make_pdf("Policy B")), "b.pdf")]
    })
    assert response.status_code == 200
    assert response.json["data"]["comparison"][3]["status"] == "Different"
    record_id = response.json["data"]["record_id"]
    saved = owner.get(f"/api/policy-records/{record_id}")
    assert saved.status_code == 200
    assert saved.json["data"]["record"]["policy_a"]["filename"] == "a.pdf"
    assert logged_client(app).get(f"/api/policy-records/{record_id}").status_code == 404


def test_compare_endpoint_rejects_wrong_count_and_invalid_pdfs(monkeypatch):
    monkeypatch.setattr(analysis_routes, "analyze_policy", lambda pages: analysis())
    client = logged_client(app)
    single = client.post("/api/compare", data={"file": (BytesIO(make_pdf()), "one.pdf")})
    assert single.status_code == 400
    invalid = client.post("/api/compare", data={
        "file": [(BytesIO(b"not a pdf"), "a.pdf"), (BytesIO(make_pdf()), "b.pdf")]
    })
    assert invalid.status_code == 400


def test_compare_endpoint_enforces_record_payload_limit(monkeypatch):
    monkeypatch.setattr(analysis_routes, "analyze_policy", lambda pages: analysis())
    monkeypatch.setattr(analysis_routes, "compare_analyses", lambda left, right: [
        {"field": "Premium", "comparison_note": "x" * MAX_RECORD_PAYLOAD_BYTES}
    ])
    response = logged_client(app).post("/api/compare", data={
        "file": [(BytesIO(make_pdf("Policy A")), "a.pdf"),
                 (BytesIO(make_pdf("Policy B")), "b.pdf")]
    })

    assert response.status_code == 413
    assert "2 MB" in response.json["message"]
