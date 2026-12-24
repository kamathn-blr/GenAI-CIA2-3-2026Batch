"""Build downloadable reports from validated, server-owned policy records."""
from io import BytesIO
import re
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    LongTable, PageBreak, Paragraph, SimpleDocTemplate, Spacer, TableStyle,
)
from werkzeug.utils import secure_filename

from services.gemini_service import FIELDS, MISSING, normalize
from services.policy_comparison_service import compare_analyses

RECORD_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")
DISCLAIMER = (
    "This report is for general information only. AI-generated content may omit or "
    "misread policy terms. Confirm all details in the original policy. This report "
    "is not legal, financial, or insurance advice."
)

ANALYSIS_GROUPS = (
    ("Coverage and benefits", ("hospitalisation", "room_rent", "icu", "daycare", "maternity", "ambulance")),
    ("Financial details", ("premium", "sum_insured", "deductibles", "co_payments", "sub_limits")),
    ("Exclusions", ("exclusions",)),
    ("Waiting periods", ("waiting_periods",)),
    ("Important conditions", ("claims", "renewals", "other_conditions", "potential_concerns")),
)
FIELD_LABELS = {
    "insurance_company": "Insurance company", "policy_name": "Policy name",
    "policy_type": "Policy type", "premium": "Premium", "sum_insured": "Sum insured",
    "deductibles": "Deductibles", "co_payments": "Co-payments", "sub_limits": "Sub-limits",
    "hospitalisation": "Hospitalisation", "room_rent": "Room rent limit", "icu": "ICU",
    "daycare": "Daycare", "maternity": "Maternity", "ambulance": "Ambulance",
    "exclusions": "Exclusions", "waiting_periods": "Waiting periods", "claims": "Claims",
    "renewals": "Renewals", "other_conditions": "Other conditions",
    "potential_concerns": "Potential concerns",
}


class ReportRecordError(ValueError):
    """The stored record is not a valid analysis or comparison report source."""


def _styles():
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name="ReportTitle", parent=styles["Title"], fontName="Helvetica-Bold",
        fontSize=20, leading=24, alignment=TA_CENTER, textColor=colors.HexColor("#175b54"),
        spaceAfter=6 * mm,
    ))
    styles.add(ParagraphStyle(
        name="SectionHeading", parent=styles["Heading2"], fontName="Helvetica-Bold",
        fontSize=13, leading=16, textColor=colors.HexColor("#175b54"),
        spaceBefore=4 * mm, spaceAfter=2 * mm, keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="FieldHeading", parent=styles["Heading3"], fontName="Helvetica-Bold",
        fontSize=10, leading=13, textColor=colors.HexColor("#294b52"),
        spaceBefore=2 * mm, spaceAfter=1 * mm, keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="ReportBody", parent=styles["BodyText"], fontName="Helvetica",
        fontSize=9, leading=12, spaceAfter=1.6 * mm, wordWrap="CJK",
    ))
    styles.add(ParagraphStyle(
        name="SmallBody", parent=styles["BodyText"], fontName="Helvetica",
        fontSize=8, leading=10, spaceAfter=1 * mm, wordWrap="CJK",
    ))
    styles.add(ParagraphStyle(
        name="TableHeader", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=8, leading=10, textColor=colors.white, wordWrap="CJK",
    ))
    return styles


def _paragraph(text, style, *, bold=False):
    safe = escape(str(text)).replace("\n", "<br/>")
    if bold:
        safe = "<b>" + safe + "</b>"
    return Paragraph(safe or " ", style)


def _footer(canvas, document):
    canvas.saveState()
    width, _ = document.pagesize
    canvas.setStrokeColor(colors.HexColor("#d8e4e2"))
    canvas.line(document.leftMargin, 13 * mm, width - document.rightMargin, 13 * mm)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#60747a"))
    canvas.drawString(document.leftMargin, 8 * mm, "Policy Atlas · Insurance policy report")
    canvas.drawRightString(width - document.rightMargin, 8 * mm, f"Page {document.page}")
    canvas.restoreState()


def _build_pdf(story, pagesize=A4):
    output = BytesIO()
    doc = SimpleDocTemplate(
        output, pagesize=pagesize, rightMargin=18 * mm, leftMargin=18 * mm,
        topMargin=17 * mm, bottomMargin=20 * mm,
        title="Policy Atlas insurance report", author="Policy Atlas",
    )
    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return output.getvalue()


def is_valid_record_id(record_id):
    return isinstance(record_id, str) and RECORD_ID_PATTERN.fullmatch(record_id) is not None


def _valid_filename(value):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= 255


def _validate_analysis(analysis, pages=None):
    if not isinstance(analysis, dict) or not set(FIELDS).issubset(analysis):
        raise ReportRecordError("Policy analysis data is incomplete.")
    page_text = {}
    if pages is not None:
        if not isinstance(pages, list) or not pages or len(pages) > 300:
            raise ReportRecordError("Source pages are missing or invalid.")
        expected = 1
        for page in pages:
            if (not isinstance(page, dict) or type(page.get("page")) is not int or
                    page["page"] != expected or not isinstance(page.get("text"), str)):
                raise ReportRecordError("Source page data is invalid.")
            page_text[expected] = normalize(page["text"])
            expected += 1
    validated = {}
    for field in FIELDS:
        items = analysis[field]
        if not isinstance(items, list) or len(items) > 500:
            raise ReportRecordError("Policy analysis findings are invalid.")
        normalized_items = []
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get("text"), str):
                raise ReportRecordError("Policy analysis finding is invalid.")
            text = item["text"]
            page_number = item.get("page")
            if page_number is None:
                if text != MISSING:
                    raise ReportRecordError("Missing source reference is invalid.")
            elif type(page_number) is not int or page_number < 1:
                raise ReportRecordError("Source page reference is invalid.")
            elif pages is not None and (
                    page_number not in page_text or normalize(text) not in page_text[page_number]):
                raise ReportRecordError("Policy excerpt does not match its cited PDF page.")
            explanation = item.get("explanation", "")
            if not isinstance(explanation, str) or len(explanation) > 500:
                raise ReportRecordError("Policy explanation is invalid.")
            normalized_items.append({"text": text, "page": page_number,
                                     "explanation": explanation})
        validated[field] = normalized_items
    return validated


def _validated_single_record(record):
    if record.record_type != "analysis":
        raise ReportRecordError("This record is not an analysed policy.")
    payload = record.payload
    if not _valid_filename(payload.get("filename")):
        raise ReportRecordError("Policy filename is missing or invalid.")
    analysis = _validate_analysis(payload.get("analysis"), payload.get("pages"))
    return payload["filename"], analysis


def _validated_comparison_record(record):
    if record.record_type != "comparison":
        raise ReportRecordError("This record is not a policy comparison.")
    payload = record.payload
    policies = []
    for key in ("policy_a", "policy_b"):
        policy = payload.get(key)
        if not isinstance(policy, dict) or not _valid_filename(policy.get("filename")):
            raise ReportRecordError("Comparison policy details are missing or invalid.")
        policies.append({"filename": policy["filename"],
                         "analysis": _validate_analysis(policy.get("analysis"))})
    comparison = payload.get("comparison")
    if not isinstance(comparison, list):
        raise ReportRecordError("Comparison findings are missing or invalid.")
    expected = compare_analyses(policies[0]["analysis"], policies[1]["analysis"])
    if comparison != expected:
        raise ReportRecordError("Comparison findings do not match the stored policy analyses.")
    return policies[0], policies[1], comparison


def _evidence_story(label, items, styles):
    story = [_paragraph(label, styles["FieldHeading"])]
    if not items:
        items = [{"text": MISSING, "page": None, "explanation": ""}]
    for item in items:
        if item["page"] is None:
            story.append(_paragraph(MISSING, styles["ReportBody"]))
            continue
        story.append(_paragraph("Original policy wording (PDF page {})".format(item["page"]),
                                styles["SmallBody"], bold=True))
        story.append(_paragraph(item["text"], styles["ReportBody"]))
        if item["explanation"]:
            story.append(_paragraph("AI-generated explanation", styles["SmallBody"], bold=True))
            story.append(_paragraph(item["explanation"], styles["ReportBody"]))
    return story


def build_single_policy_report(record):
    filename, analysis = _validated_single_record(record)
    styles = _styles()
    story = [
        _paragraph("Policy Atlas", styles["ReportTitle"]),
        _paragraph("Insurance Policy Report", styles["SectionHeading"]),
        _paragraph("Uploaded document: " + filename, styles["ReportBody"]),
        _paragraph("Policy details", styles["SectionHeading"]),
    ]
    for field in ("insurance_company", "policy_name", "policy_type"):
        story.extend(_evidence_story(FIELD_LABELS[field], analysis[field], styles))
    for group, fields in ANALYSIS_GROUPS:
        story.append(_paragraph(group, styles["SectionHeading"]))
        for field in fields:
            story.extend(_evidence_story(FIELD_LABELS[field], analysis[field], styles))
    story.extend([Spacer(1, 4 * mm), _paragraph("Disclaimer", styles["SectionHeading"]),
                  _paragraph(DISCLAIMER, styles["ReportBody"])])
    safe_name = secure_filename(filename.rsplit(".", 1)[0]) or "policy"
    return _build_pdf(story), f"policy-atlas-{safe_name}-report.pdf"


def _comparison_cell(items, styles):
    output = []
    if not items:
        items = [{"text": MISSING, "page": None, "explanation": ""}]
    for item in items:
        if item["page"] is None:
            output.append(_paragraph(MISSING, styles["SmallBody"]))
            continue
        output.append(_paragraph("Original wording · PDF page {}".format(item["page"]),
                                 styles["SmallBody"], bold=True))
        output.extend(_comparison_text(item["text"], styles["SmallBody"]))
        if item["explanation"]:
            output.append(_paragraph("AI-generated explanation", styles["SmallBody"], bold=True))
            output.extend(_comparison_text(item["explanation"], styles["SmallBody"]))
    return output


def _comparison_text(text, style):
    # Bound individual flowables so a single excerpt cannot exceed a page.
    # Keep line breaks bounded too, since they consume vertical space.
    paragraphs = []
    while text:
        end = min(len(text), 400)
        newline = text.find("\n", 0, end)
        for _ in range(11):
            if newline < 0:
                break
            newline = text.find("\n", newline + 1, end)
        if newline >= 0:
            end = newline + 1
        elif end < len(text):
            space = text.rfind(" ", 0, end)
            if space > 0:
                end = space + 1
        paragraphs.append(_paragraph(text[:end], style))
        text = text[end:]
    return paragraphs or [_paragraph(" ", style)]


def build_comparison_report(record):
    policy_a, policy_b, comparison = _validated_comparison_record(record)
    styles = _styles()
    story = [
        _paragraph("Policy Atlas", styles["ReportTitle"]),
        _paragraph("Insurance Policy Comparison Report", styles["SectionHeading"]),
        _paragraph("Policy A: " + policy_a["filename"], styles["ReportBody"]),
        _paragraph("Policy B: " + policy_b["filename"], styles["ReportBody"]),
        _paragraph("Side-by-side comparison", styles["SectionHeading"]),
    ]
    table_data = [[
        _paragraph("Policy detail", styles["TableHeader"]),
        _paragraph("Result", styles["TableHeader"]),
        _paragraph("Policy A", styles["TableHeader"]),
        _paragraph("Policy B", styles["TableHeader"]),
    ]]
    for row in comparison:
        if not isinstance(row, dict) or not all(k in row for k in
                                                ("field", "status", "policy_a", "policy_b", "comparison_note")):
            raise ReportRecordError("Comparison row is invalid.")
        table_data.append([
            _paragraph(row["field"], styles["SmallBody"], bold=True),
            _paragraph(row["status"], styles["SmallBody"]),
            _comparison_cell(row["policy_a"], styles),
            _comparison_cell(row["policy_b"], styles),
        ])
    # SimpleDocTemplate's frame has 6 pt of padding on each side.
    table_width = landscape(A4)[0] - 2 * 18 * mm - 12
    detail_width, result_width = 32 * mm, 27 * mm
    policy_width = (table_width - detail_width - result_width) / 2
    table = LongTable(table_data, colWidths=[detail_width, result_width, policy_width, policy_width],
                      repeatRows=1, splitByRow=1, splitInRow=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#175b54")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd9d8")),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(table)

    differences = [row for row in comparison if row["status"] in ("Different", "Requires review")]
    missing = [row for row in comparison if row["status"].startswith("Missing")]
    story.append(_paragraph("Important differences", styles["SectionHeading"]))
    if differences:
        for row in differences:
            story.append(_paragraph(row["field"] + " · " + row["status"], styles["FieldHeading"]))
            story.append(_paragraph(row["comparison_note"], styles["ReportBody"]))
    else:
        story.append(_paragraph(MISSING, styles["ReportBody"]))
    story.append(_paragraph("Missing information", styles["SectionHeading"]))
    if missing:
        for row in missing:
            story.append(_paragraph(row["field"] + ": " + row["status"], styles["ReportBody"]))
    else:
        story.append(_paragraph(MISSING, styles["ReportBody"]))

    story.append(_paragraph("AI explanations", styles["SectionHeading"]))
    explanation_count = 0
    for label, policy in (("Policy A", policy_a), ("Policy B", policy_b)):
        for field in FIELDS:
            for item in policy["analysis"][field]:
                if item["explanation"]:
                    explanation_count += 1
                    story.append(_paragraph(f"{label} · {FIELD_LABELS[field]}",
                                            styles["SmallBody"], bold=True))
                    story.append(_paragraph(item["explanation"], styles["ReportBody"]))
                    if item["page"] is not None:
                        story.append(_paragraph(f"Source: PDF page {item['page']}", styles["SmallBody"]))
    if explanation_count == 0:
        story.append(_paragraph(MISSING, styles["ReportBody"]))
    story.extend([Spacer(1, 4 * mm), _paragraph("Disclaimer", styles["SectionHeading"]),
                  _paragraph(DISCLAIMER, styles["ReportBody"])])
    return _build_pdf(story, pagesize=landscape(A4)), "policy-atlas-comparison-report.pdf"
