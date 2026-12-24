from conftest import logged_client
from frontend_app import app, PAGES


def test_workspace_pages():
    client = logged_client(app)
    assert b"Understand your" in client.get("/").data
    for page in PAGES:
        response = client.get("/workspace/" + page)
        assert response.status_code == 200
        assert PAGES[page].encode() in response.data


def test_assets_and_health():
    client = logged_client(app)
    assert client.get("/ui-assets/workspace.css").status_code == 200
    assert client.get("/ui-assets/workspace.js").status_code == 200
    assert client.get("/api/health").json["success"]
    assert client.get("/workspace/unknown").status_code == 404


def test_policy_analysis_page_has_grounding_and_disclaimer():
    response = logged_client(app).get("/workspace/analysis")
    assert response.status_code == 200
    assert b"Original policy wording" in response.data
    assert b"AI-generated explanations" in response.data
    assert b"not insurance, legal, or financial advice" in response.data
    assert b"saved-analysis-content" in response.data


def test_report_download_controls_are_available_in_analysis_and_comparison_flows():
    client = logged_client(app)
    analysis = client.get("/workspace/analysis").data
    comparison = client.get("/workspace/compare").data
    upload = client.get("/workspace/upload").data
    assert b'id="saved-analysis-report-download"' in analysis
    assert b'id="comparison-report-download"' in comparison
    assert b'id="analysis-report-download"' in upload


def test_report_page_explains_download_availability():
    response = logged_client(app).get("/workspace/reports")
    assert response.status_code == 200
    assert b"Access downloadable policy reports." in response.data


def test_compare_page_has_two_file_flow_and_side_by_side_table():
    response = logged_client(app).get("/workspace/compare")
    assert response.status_code == 200
    assert b'data-count="2"' in response.data
    assert b'id="compare-policies"' in response.data
    assert b'id="comparison-content"' in response.data
    assert b"Policy A" in response.data
    assert b"Policy B" in response.data


def test_terminology_page_has_requested_terms_and_educational_note():
    response = logged_client(app).get("/workspace/terms")
    page = response.data.decode("utf-8")
    assert response.status_code == 200
    assert 'id="term-search"' in page
    assert "Search by term or by words in its explanation." in page
    assert "general learning aids" in page
    for term in [
        "Premium", "Sum Insured", "Deductible", "Co-payment", "Waiting Period",
        "Pre-existing Disease", "Exclusions", "Cashless Claim", "Reimbursement Claim",
        "Network Hospital", "No Claim Bonus", "Room Rent Limit", "Sub-limit", "Grace Period",
    ]:
        assert f"<summary>{term}</summary>" in page
    assert "No matching terms. Try another search." in page


def test_insurance_glossary_is_linked_in_main_navigation_and_searchable():
    client = logged_client(app)
    navigation = client.get("/workspace/upload").data.decode("utf-8")
    glossary = client.get("/workspace/terms").data.decode("utf-8")

    assert "Insurance Glossary" in navigation
    assert 'href="/workspace/terms"' in navigation
    assert "Insurance Glossary" in glossary
    assert 'id="term-search"' in glossary
    assert 'class="term-list"' in glossary
    assert "Premium" in glossary
    assert "Grace Period" in glossary


def test_policy_analysis_page_has_grounding_and_disclaimer():
    response = logged_client(app).get("/workspace/analysis")
    assert response.status_code == 200
    assert b"Original policy wording" in response.data
    assert b"AI-generated explanations" in response.data
    assert b"not insurance, legal, or financial advice" in response.data
    assert b"saved-analysis-content" in response.data
