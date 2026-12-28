from io import BytesIO
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph, Spacer, Table, TableStyle

from app.schemas.comparison import ComparisonResponse
from app.schemas.report import ReportPolicy

NAVY = colors.HexColor('#0b2344')
MUTED = colors.HexColor('#64748b')
LIGHT = colors.HexColor('#f1f5f9')

class ReportDocument(BaseDocTemplate):
    def __init__(self, buffer):
        super().__init__(buffer, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=25 * mm, bottomMargin=20 * mm, title='InsureAI Policy Report', author='InsureAI')
        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id='normal')
        self.addPageTemplates([PageTemplate(id='report', frames=frame, onPage=self.draw_header_footer)])

    def draw_header_footer(self, canvas, doc):
        canvas.saveState(); canvas.setFillColor(NAVY); canvas.setFont('Helvetica-Bold', 11); canvas.drawString(self.leftMargin, A4[1] - 15 * mm, 'InsureAI')
        canvas.setFillColor(MUTED); canvas.setFont('Helvetica', 8); canvas.drawRightString(A4[0] - self.rightMargin, A4[1] - 15 * mm, 'Insurance policy intelligence')
        canvas.setStrokeColor(colors.HexColor('#dbe4ef')); canvas.line(self.leftMargin, A4[1] - 18 * mm, A4[0] - self.rightMargin, A4[1] - 18 * mm); canvas.line(self.leftMargin, 14 * mm, A4[0] - self.rightMargin, 14 * mm)
        canvas.setFillColor(MUTED); canvas.drawString(self.leftMargin, 9 * mm, 'Educational use only · Verify important details in the original policy'); canvas.drawRightString(A4[0] - self.rightMargin, 9 * mm, f'Page {doc.page}'); canvas.restoreState()

def _styles():
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name='ReportTitle', parent=styles['Title'], fontName='Helvetica-Bold', fontSize=24, leading=29, textColor=NAVY, spaceAfter=8))
    styles.add(ParagraphStyle(name='Section', parent=styles['Heading2'], fontName='Helvetica-Bold', fontSize=14, leading=18, textColor=NAVY, spaceBefore=12, spaceAfter=7))
    styles.add(ParagraphStyle(name='BodySmall', parent=styles['BodyText'], fontSize=9, leading=13, textColor=colors.HexColor('#334155')))
    styles.add(ParagraphStyle(name='Cell', parent=styles['BodyText'], fontSize=8, leading=11, textColor=colors.HexColor('#334155')))
    styles.add(ParagraphStyle(name='CellStrong', parent=styles['BodyText'], fontName='Helvetica-Bold', fontSize=8, leading=11, textColor=NAVY))
    return styles

def _p(value, style):
    text = 'Not found' if value is None or value == '' else str(value)
    return Paragraph(text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'), style)

def _table_style():
    return TableStyle([('BACKGROUND', (0, 0), (-1, 0), NAVY), ('TEXTCOLOR', (0, 0), (-1, 0), colors.white), ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, LIGHT]), ('GRID', (0, 0), (-1, -1), .3, colors.HexColor('#dbe4ef')), ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5)])

def _field_rows(policy, styles):
    rows = []
    for key, evidence in policy.extraction.model_dump().items():
        label = key.replace('_', ' ').title(); source = f"Page {evidence.get('source_page')}" if evidence.get('source_page') else 'No page reference'; value = evidence.get('value') if evidence.get('value') is not None else 'Information not found in the uploaded policy.'
        rows.append([_p(label, styles['CellStrong']), _p(value, styles['Cell']), _p(f"{source}<br/>{evidence.get('status', 'unclear')}<br/>{evidence.get('supporting_text') or 'No supporting text'}", styles['Cell'])])
    return rows

def generate_policy_report(policy: ReportPolicy) -> bytes:
    buffer = BytesIO(); doc = ReportDocument(buffer); styles = _styles(); story = [Paragraph('Insurance policy report', styles['ReportTitle']), Paragraph(f"Generated {datetime.now(timezone.utc).strftime('%d %b %Y, %H:%M UTC')}", styles['BodySmall']), Spacer(1, 8)]
    details = [['Policy', policy.policy_name], ['Provider', policy.provider or 'Not found'], ['Policy type', policy.policy_type or 'Not found'], ['Policy ID', policy.policy_id]]
    info = Table([[_p(k, styles['CellStrong']), _p(v, styles['Cell'])] for k, v in details], colWidths=[42 * mm, 120 * mm]); info.setStyle(_table_style()); story.append(info)
    story += [Paragraph('AI-generated summary', styles['Section']), Paragraph(policy.summary or 'Information not found in the uploaded policy.', styles['BodySmall']), Paragraph('Validated policy details and evidence', styles['Section'])]
    evidence = Table([[_p('Field', styles['CellStrong']), _p('Extracted value', styles['CellStrong']), _p('Evidence and source', styles['CellStrong'])]] + _field_rows(policy, styles), colWidths=[42 * mm, 45 * mm, 75 * mm], repeatRows=1); evidence.setStyle(_table_style()); story += [evidence, Spacer(1, 12), Paragraph('Disclaimer', styles['Section']), Paragraph('This report is for educational and informational use only. It is not insurance, legal, or financial advice. Review the original policy wording before making a decision.', styles['BodySmall'])]
    doc.build(story); return buffer.getvalue()

def generate_comparison_report(comparison: ComparisonResponse) -> bytes:
    buffer = BytesIO(); doc = ReportDocument(buffer); styles = _styles(); story = [Paragraph('Policy comparison report', styles['ReportTitle']), Paragraph(f"Generated {datetime.now(timezone.utc).strftime('%d %b %Y, %H:%M UTC')}", styles['BodySmall']), Spacer(1, 8), Paragraph('Policies compared', styles['Section'])]
    policy_rows = [[_p('Policy', styles['CellStrong']), _p('Provider', styles['CellStrong']), _p('Type', styles['CellStrong'])]]
    policy_rows += [[_p(p.policy_name, styles['Cell']), _p(p.extraction.insurance_provider.value, styles['Cell']), _p(p.extraction.policy_type.value, styles['Cell'])] for p in comparison.policies]
    policy_table = Table(policy_rows, colWidths=[70 * mm, 55 * mm, 37 * mm], repeatRows=1); policy_table.setStyle(_table_style()); story.append(policy_table); story.append(Paragraph('Comparison fields and important differences', styles['Section']))
    rows = [[_p('Field', styles['CellStrong']), *[_p(p.policy_name, styles['CellStrong']) for p in comparison.policies], _p('Assessment', styles['CellStrong'])]]
    for field in comparison.fields:
        values = {value.policy_id: value for value in field.values}; assessments = ', '.join(f"{policy.policy_name}: {field.assessments.get(policy.policy_id, 'unclear')}" for policy in comparison.policies)
        rows.append([_p(field.label, styles['CellStrong']), *[_p(values.get(policy.policy_id).evidence.value if values.get(policy.policy_id) else None, styles['Cell']) for policy in comparison.policies], _p(f"{assessments}<br/>{field.tradeoff_explanation}", styles['Cell'])])
    table = Table(rows, colWidths=[42 * mm] + [35 * mm] * len(comparison.policies) + [55 * mm], repeatRows=1); table.setStyle(_table_style()); story += [table, Spacer(1, 12), Paragraph('Disclaimer', styles['Section']), Paragraph(comparison.disclaimer, styles['BodySmall'])]
    doc.build(story); return buffer.getvalue()
