from conftest import logged_client
from io import BytesIO

from reportlab.pdfgen import canvas

from frontend_app import app
from routes import analysis_routes
from routes.policy_record_routes import record_store
from services.gemini_service import FIELDS, MISSING


def _small_pdf():
    stream = BytesIO()
    pdf = canvas.Canvas(stream)
    pdf.drawString(72, 720, "Health Policy")
    pdf.save()
    stream.seek(0)
    return stream


def test_activity_is_scoped_and_includes_comparisons():
    client = logged_client(app)
    other = logged_client(app)
    client.get("/api/activity")
    with client.session_transaction() as session:
        owner = session["policy_record_owner"]
    analysis = record_store.create(owner, {"filename": "a.pdf", "analysis": {}}, "analysis")
    comparison = record_store.create(owner, {
        "policy_a": {"filename": "a.pdf"}, "policy_b": {"filename": "b.pdf"}
    }, "comparison")
    try:
        record_store.mark_report_generated(analysis.record_id, owner)
        data = client.get("/api/activity").json["data"]
        assert {r["type"] for r in data} == {"analysis", "comparison"}
        assert next(r for r in data if r["type"] == "analysis")["reports_generated"] == 1
        assert other.get("/api/activity").json["data"] == []
        assert len(client.get("/api/policy-records").json["data"]) == 1
        assert b"history-activity" in client.get("/workspace/history").data
        assert b"dashboard-activity" in client.get("/workspace/dashboard").data
    finally:
        record_store.delete(analysis.record_id, owner)
        record_store.delete(comparison.record_id, owner)


def test_completed_analysis_is_returned_for_history_and_dashboard(monkeypatch):
    analysis = {field: [{"text": MISSING, "page": None}] for field in FIELDS}
    analysis["policy_name"] = [{"text": "Health Policy", "page": 1}]
    monkeypatch.setattr(analysis_routes, "analyze_policy", lambda pages: analysis)
    client = logged_client(app)

    completed = client.post("/api/analyze", data={
        "file": (_small_pdf(), "health-policy.pdf"),
    })
    assert completed.status_code == 200
    record_id = completed.json["data"]["record_id"]
    activity = client.get("/api/activity")

    assert activity.status_code == 200
    matching = next(item for item in activity.json["data"] if item["id"] == record_id)
    assert matching["filename"] == "health-policy.pdf"
    assert matching["type"] == "analysis"
    assert b"history-activity" in client.get("/workspace/history").data
    assert b"dashboard-activity" in client.get("/workspace/dashboard").data

    with client.session_transaction() as session:
        owner = session["policy_record_owner"]
    assert record_store.delete(record_id, owner)
