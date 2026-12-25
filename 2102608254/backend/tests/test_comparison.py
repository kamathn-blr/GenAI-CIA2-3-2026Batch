from urllib.parse import parse_qs, urlparse

import pytest

from app import create_app
from app.services.policy_comparison_service import PolicyComparisonError, SupabasePolicyComparisonService
from app.services.supabase_document_service import SupabaseDocumentError, SupabaseDocumentService

USER_A = "11111111-1111-4111-8111-111111111111"
USER_B = "22222222-2222-4222-8222-222222222222"
DOC_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
DOC_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
DOC_FOREIGN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"


def analysis(name, sum_insured, benefit, page):
    return {
        "policy_name": name,
        "policy_type": "Health insurance",
        "sum_insured": sum_insured,
        "coverage_benefits": [{"name": "Hospitalisation", "details": benefit, "source_pages": [page]}],
        "waiting_periods": [{"type": "Pre-existing disease", "duration": "36 months", "details": "As stated", "source_pages": [page]}],
        "exclusions": [{"item": "Cosmetic treatment", "details": "Excluded unless required after an accident", "source_pages": [page]}],
        "limitations_and_sub_limits": [{"item": "Room rent", "limit": "1% per day", "details": "Daily cap", "source_pages": [page]}],
        "important_conditions": [{"condition": "Claim notice", "details": "Notify within the stated period", "source_pages": [page]}],
        "pre_hospitalisation_coverage": {"status": "specified", "duration": "30 days", "details": "Before admission", "source_pages": [page]},
        "post_hospitalisation_coverage": {"status": "not_specified", "duration": "", "details": "", "source_pages": []},
    }


class ScopedClient:
    def __init__(self, documents, analyses):
        self.documents = documents
        self.analyses = analyses
        self.calls = []

    def request(self, method, path, **_kwargs):
        self.calls.append((method, path))
        query = parse_qs(urlparse(path).query)
        owner_filter = query.get("owner_id", [""])[0].removeprefix("eq.")
        if "/documents?" in path:
            document_id = query.get("id", [""])[0].removeprefix("eq.")
            row = self.documents.get(document_id)
            return [row] if row and row["owner_id"] == owner_filter else []
        if "/policy_analyses?" in path:
            document_id = query.get("document_id", [""])[0].removeprefix("eq.")
            row = self.analyses.get(document_id)
            return [row] if row and row["owner_id"] == owner_filter else []
        raise AssertionError(f"Unexpected request path: {path}")


def make_service(document_rows=None, analysis_rows=None):
    app = create_app({
        "TESTING": True,
        "SUPABASE_URL": "https://example.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "public-test-key",
        "SUPABASE_STORAGE_BUCKET": "policy-documents",
    })
    with app.app_context():
        documents = SupabaseDocumentService(USER_A, "user-token")
        documents.client = ScopedClient(document_rows or {}, analysis_rows or {})
        return SupabasePolicyComparisonService(USER_A, "user-token", document_service=documents)


def document_row(document_id, owner_id, filename):
    return {
        "id": document_id,
        "owner_id": owner_id,
        "filename": filename,
        "storage_path": f"{owner_id}/{document_id}/document.pdf",
    }


def analysis_row(document_id, owner_id, value):
    return {"id": f"analysis-{document_id}", "document_id": document_id, "owner_id": owner_id, "analysis_json": value}


def seeded_service():
    documents = {DOC_A: document_row(DOC_A, USER_A, "Policy A.pdf"), DOC_B: document_row(DOC_B, USER_A, "Policy B.pdf")}
    analyses = {
        DOC_A: analysis_row(DOC_A, USER_A, analysis("Plan A", "$5 lakh", "Room and board as specified", 2)),
        DOC_B: analysis_row(DOC_B, USER_A, analysis("Plan B", "$10 lakh", "Hospitalisation expenses subject to terms", 4)),
    }
    return make_service(documents, analyses)


def test_comparison_loads_both_saved_analyses_and_preserves_owner_filters():
    service = seeded_service()
    result = service.compare_documents([DOC_A, DOC_B])

    assert result["documents"]["left"]["filename"] == "Policy A.pdf"
    sections = {section["title"]: section["rows"] for section in result["sections"]}
    overview = {row["label"]: row for row in sections["Policy overview"]}
    assert overview["Sum insured"]["status"] == "different"
    benefit = sections["Coverage benefits"][0]
    assert benefit["status"] == "different"
    assert benefit["left"]["source_pages"] == [2]
    assert benefit["right"]["source_pages"] == [4]
    assert "Pre-existing disease conditions" in sections
    assert sections["Post-hospitalisation coverage"][0]["left"]["value"] == "Not specified in extracted policy text"
    assert all("owner_id=eq." + USER_A in path for _, path in service.client.calls)
    assert USER_B not in " ".join(path for _, path in service.client.calls)


def test_comparison_reports_unanalyzed_policy_without_inventing_coverage():
    documents = {DOC_A: document_row(DOC_A, USER_A, "Policy A.pdf"), DOC_B: document_row(DOC_B, USER_A, "Policy B.pdf")}
    analyses = {DOC_A: analysis_row(DOC_A, USER_A, analysis("Plan A", "$5 lakh", "Hospital cover", 1))}
    service = make_service(documents, analyses)

    with pytest.raises(PolicyComparisonError) as error:
        service.compare_documents([DOC_A, DOC_B])

    assert error.value.code == "analysis_required"
    assert error.value.status_code == 409


def test_comparison_cannot_retrieve_another_users_document_or_analysis():
    documents = {DOC_A: document_row(DOC_A, USER_A, "Policy A.pdf"), DOC_FOREIGN: document_row(DOC_FOREIGN, USER_B, "Private.pdf")}
    analyses = {DOC_A: analysis_row(DOC_A, USER_A, analysis("Plan A", "$5 lakh", "Hospital cover", 1))}
    service = make_service(documents, analyses)

    with pytest.raises(SupabaseDocumentError) as error:
        service.compare_documents([DOC_A, DOC_FOREIGN])

    assert getattr(error.value, "code", None) == "document_not_found"
    assert not any("policy_analyses" in path and DOC_FOREIGN in path for _, path in service.client.calls)
    assert all("owner_id=eq." + USER_A in path for _, path in service.client.calls)


@pytest.mark.parametrize("document_ids", [[DOC_A], [DOC_A, DOC_A], ["bad-id", DOC_B], None])
def test_comparison_validates_two_distinct_document_ids(document_ids):
    service = seeded_service()
    with pytest.raises(PolicyComparisonError):
        service.compare_documents(document_ids)
    assert service.client.calls == []


def test_comparison_endpoint_requires_authentication():
    app = create_app({"TESTING": True})
    response = app.test_client().post("/api/comparisons", json={"document_ids": [DOC_A, DOC_B]})
    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_required"


def test_comparison_endpoint_uses_verified_user_and_returns_comparison():
    app = create_app({"TESTING": True})
    app.extensions["supabase_jwt_verifier"] = type("Verifier", (), {"verify": lambda self, token: USER_A})()

    class FakeComparisonService:
        def __init__(self):
            self.received = None

        def compare_documents(self, document_ids):
            self.received = document_ids
            return {"documents": {"left": {"filename": "A.pdf"}, "right": {"filename": "B.pdf"}}, "sections": []}

    fake = FakeComparisonService()
    app.extensions["policy_comparison_service_factory"] = lambda user_id, token: fake if user_id == USER_A and token == "verified-token" else None
    response = app.test_client().post(
        "/api/comparisons",
        json={"document_ids": [DOC_A, DOC_B]},
        headers={"Authorization": "Bearer verified-token"},
    )
    assert response.status_code == 200
    assert fake.received == [DOC_A, DOC_B]
    assert response.get_json()["data"]["comparison"]["documents"]["left"]["filename"] == "A.pdf"
