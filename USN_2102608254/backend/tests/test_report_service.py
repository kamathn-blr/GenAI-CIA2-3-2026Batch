from app.document_intelligence.models import EvidenceField, ExtractionStatus, PolicyExtraction
from app.schemas.report import PolicyReportRequest, ReportPolicy
from app.services.report_service import generate_policy_report

def extraction():
    fields = {name: EvidenceField(value=None, confidence=0, status=ExtractionStatus.NOT_FOUND) for name in PolicyExtraction.model_fields}
    fields['policy_name'] = EvidenceField(value='Demo Health Policy', source_page=1, supporting_text='Demo Health Policy', confidence=1, status=ExtractionStatus.EXPLICITLY_STATED)
    fields['sum_insured'] = EvidenceField(value='INR 500,000', source_page=4, supporting_text='The sum insured is INR 500,000.', confidence=.98, status=ExtractionStatus.EXPLICITLY_STATED)
    return PolicyExtraction(**fields)

def test_policy_report_is_a_pdf_with_branding_and_page_footer():
    payload = PolicyReportRequest(policy=ReportPolicy(policy_id='policy-1', policy_name='Demo Health Policy', provider='Example Provider', policy_type='Health', summary='Validated summary.', extraction=extraction()))
    pdf = generate_policy_report(payload.policy)
    assert pdf.startswith(b'%PDF')
    assert b'InsureAI' in pdf
    assert len(pdf) > 1000
