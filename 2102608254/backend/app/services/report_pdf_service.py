from __future__ import annotations

from io import BytesIO
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle
from werkzeug.utils import secure_filename


STATUS_LABELS = {
    "same": "Same in saved analyses",
    "different": "Different",
    "missing_left": "Not found in Policy A analysis",
    "missing_right": "Not found in Policy B analysis",
    "missing_both": "Not specified in either analysis",
}


def _register_report_font() -> tuple[str, str]:
    """Use a Unicode font when available so amounts and policy text remain readable."""
    candidates = (
        (Path("C:/Windows/Fonts/arial.ttf"), Path("C:/Windows/Fonts/arialbd.ttf")),
        (Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),
    )
    for regular, bold in candidates:
        if regular.is_file() and bold.is_file():
            if "PolicyAtlasUnicode" not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont("PolicyAtlasUnicode", str(regular)))
                pdfmetrics.registerFont(TTFont("PolicyAtlasUnicode-Bold", str(bold)))
            return "PolicyAtlasUnicode", "PolicyAtlasUnicode-Bold"
    return "Helvetica", "Helvetica-Bold"


def _paragraph_styles() -> dict[str, ParagraphStyle]:
    regular, bold = _register_report_font()
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle("PolicyAtlasTitle", parent=base["Title"], fontName=bold, fontSize=20, leading=25, textColor=colors.HexColor("#0f172a"), spaceAfter=5),
        "subtitle": ParagraphStyle("PolicyAtlasSubtitle", parent=base["Normal"], fontName=regular, fontSize=9, leading=13, textColor=colors.HexColor("#475569"), spaceAfter=12),
        "section": ParagraphStyle("PolicyAtlasSection", parent=base["Heading2"], fontName=bold, fontSize=12, leading=16, textColor=colors.HexColor("#1d4ed8"), spaceBefore=10, spaceAfter=6, keepWithNext=True),
        "label": ParagraphStyle("PolicyAtlasLabel", parent=base["Normal"], fontName=bold, fontSize=9, leading=12, textColor=colors.HexColor("#1e293b"), spaceBefore=5, spaceAfter=2, keepWithNext=True),
        "body": ParagraphStyle("PolicyAtlasBody", parent=base["BodyText"], fontName=regular, fontSize=9, leading=13, textColor=colors.HexColor("#334155"), spaceAfter=3, splitLongWords=True),
        "small": ParagraphStyle("PolicyAtlasSmall", parent=base["BodyText"], fontName=regular, fontSize=7.5, leading=10, textColor=colors.HexColor("#64748b"), spaceAfter=4, splitLongWords=True),
        "table_head": ParagraphStyle("PolicyAtlasTableHead", parent=base["Normal"], fontName=bold, fontSize=8, leading=10, textColor=colors.white),
        "table_body": ParagraphStyle("PolicyAtlasTableBody", parent=base["BodyText"], fontName=regular, fontSize=8, leading=11, textColor=colors.HexColor("#334155"), splitLongWords=True),
        "table_label": ParagraphStyle("PolicyAtlasTableLabel", parent=base["Normal"], fontName=bold, fontSize=8.5, leading=11, textColor=colors.HexColor("#1e293b")),
        "center": ParagraphStyle("PolicyAtlasCenter", parent=base["Normal"], fontName=regular, fontSize=8, leading=10, alignment=TA_CENTER),
    }


def _safe_text(value: Any) -> str:
    if value is None:
        return "Not specified in saved analysis"
    if not isinstance(value, str):
        value = str(value)
    return escape(value).replace("\r\n", "\n").replace("\r", "\n").replace("\n", "<br/>")


def _filename_part(value: str) -> str:
    cleaned = secure_filename(Path(value).stem)[:48]
    return cleaned or "policy"


def _page_footer(canvas, document) -> None:
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.drawString(document.leftMargin, 10 * mm, "Policy Atlas - Private report")
    canvas.drawRightString(document.pagesize[0] - document.rightMargin, 10 * mm, f"Page {document.page}")
    canvas.restoreState()


def _document(title: str, subtitle: str, pagesize=A4) -> tuple[BytesIO, SimpleDocTemplate, list]:
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=pagesize,
        rightMargin=17 * mm,
        leftMargin=17 * mm,
        topMargin=17 * mm,
        bottomMargin=19 * mm,
        title=title,
        author="Policy Atlas",
        pageCompression=1,
    )
    styles = _paragraph_styles()
    story = [Paragraph(_safe_text(title), styles["title"]), Paragraph(_safe_text(subtitle), styles["subtitle"])]
    return buffer, doc, story


def _source_line(pages: Any) -> str:
    if not isinstance(pages, list):
        return ""
    valid = sorted({page for page in pages if type(page) is int and page > 0})
    return f"Source pages: {', '.join(map(str, valid))}" if valid else ""


def build_policy_analysis_pdf(document: dict[str, Any], record: dict[str, Any]) -> bytes:
    analysis = record.get("analysis_json")
    if not isinstance(analysis, dict):
        raise ValueError("Saved analysis is invalid")
    title_name = analysis.get("policy_name") or document.get("filename") or "Policy analysis"
    buffer, doc, story = _document("Insurance Policy Analysis", str(title_name))
    styles = _paragraph_styles()
    story.append(Paragraph("Policy overview", styles["section"]))
    for label, key in (("Policy name", "policy_name"), ("Policy type", "policy_type"), ("Sum insured", "sum_insured")):
        story.append(Paragraph(f"{escape(label)}: {_safe_text(analysis.get(key))}", styles["body"]))

    detail_sections = (
        ("Coverage benefits", "coverage_benefits", "name", ("details",)),
        ("Waiting periods", "waiting_periods", "type", ("duration", "details")),
        ("Exclusions", "exclusions", "item", ("details",)),
        ("Limitations and sub-limits", "limitations_and_sub_limits", "item", ("limit", "details")),
        ("Important conditions", "important_conditions", "condition", ("details",)),
    )
    for heading, key, label_key, detail_keys in detail_sections:
        story.append(Paragraph(escape(heading), styles["section"]))
        items = analysis.get(key)
        if not isinstance(items, list) or not items:
            story.append(Paragraph("No details were specified in the saved analysis. This does not establish that coverage or a condition is unavailable.", styles["body"]))
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            label = item.get(label_key) if isinstance(item.get(label_key), str) else "Policy detail"
            story.append(Paragraph(_safe_text(label), styles["label"]))
            for detail_key in detail_keys:
                detail = item.get(detail_key)
                if isinstance(detail, str) and detail.strip():
                    prefix = {"duration": "Duration", "limit": "Limit", "details": "Details"}.get(detail_key, detail_key.title())
                    story.append(Paragraph(f"<b>{escape(prefix)}:</b> {_safe_text(detail)}", styles["body"]))
            source = _source_line(item.get("source_pages"))
            if source:
                story.append(Paragraph(escape(source), styles["small"]))

    for heading, key in (("Pre-hospitalisation coverage", "pre_hospitalisation_coverage"), ("Post-hospitalisation coverage", "post_hospitalisation_coverage")):
        story.append(Paragraph(escape(heading), styles["section"]))
        item = analysis.get(key)
        if not isinstance(item, dict):
            story.append(Paragraph("Not specified in saved analysis. This does not establish that coverage is unavailable.", styles["body"]))
            continue
        if item.get("status") == "not_specified":
            story.append(Paragraph("Not specified in extracted policy text. This does not establish that coverage is unavailable.", styles["body"]))
        else:
            if item.get("duration"):
                story.append(Paragraph(f"<b>Duration:</b> {_safe_text(item['duration'])}", styles["body"]))
            if item.get("details"):
                story.append(Paragraph(_safe_text(item["details"]), styles["body"]))
        source = _source_line(item.get("source_pages"))
        if source:
            story.append(Paragraph(escape(source), styles["small"]))

    story.append(Spacer(1, 6))
    story.append(Paragraph("AI-extracted content can omit or misread policy wording. Confirm important details against the original policy document.", styles["small"]))
    doc.build(story, onFirstPage=_page_footer, onLaterPages=_page_footer)
    return buffer.getvalue()


def _text_chunks(value: Any, max_length: int = 1200) -> list[str]:
    text = value if isinstance(value, str) and value else "Not specified in saved analysis"
    chunks = []
    while text:
        if len(text) <= max_length:
            chunks.append(text)
            break
        split_at = text.rfind(" ", 0, max_length)
        if split_at < max_length // 2:
            split_at = max_length
        chunks.append(text[:split_at])
        text = text[split_at:].lstrip()
    return chunks or ["Not specified in saved analysis"]


def _cell_text(cell: Any) -> tuple[str, list[int]]:
    if not isinstance(cell, dict):
        return "No matching entry was found in this saved analysis. This does not establish that coverage is unavailable.", []
    pages = cell.get("source_pages") if isinstance(cell.get("source_pages"), list) else []
    return (cell.get("value") if isinstance(cell.get("value"), str) else "Not specified in saved analysis", pages)


def build_comparison_pdf(comparison: dict[str, Any]) -> bytes:
    documents = comparison.get("documents")
    sections = comparison.get("sections")
    if not isinstance(documents, dict) or not isinstance(sections, list):
        raise ValueError("Saved comparison is invalid")
    left_name = str((documents.get("left") or {}).get("filename") or "Policy A")
    right_name = str((documents.get("right") or {}).get("filename") or "Policy B")
    buffer, doc, story = _document("Insurance Policy Comparison", f"{left_name}  |  {right_name}", landscape(A4))
    styles = _paragraph_styles()
    for section in sections:
        if not isinstance(section, dict):
            continue
        story.append(Paragraph(_safe_text(section.get("title") or "Policy details"), styles["section"]))
        rows = section.get("rows")
        if not isinstance(rows, list) or not rows:
            story.append(Paragraph("No saved analysis details are available for this section.", styles["body"]))
            continue
        for row in rows:
            if not isinstance(row, dict):
                continue
            label = row.get("label") if isinstance(row.get("label"), str) else "Policy detail"
            status = STATUS_LABELS.get(row.get("status"), "Compared")
            story.append(Paragraph(f"{_safe_text(label)} &nbsp; <font color='#64748b'>({_safe_text(status)})</font>", styles["label"]))

            left_text, left_pages = _cell_text(row.get("left"))
            right_text, right_pages = _cell_text(row.get("right"))
            if left_pages:
                left_text = f"{left_text}\nSource pages: {', '.join(map(str, _source_numbers(left_pages)))}"
            if right_pages:
                right_text = f"{right_text}\nSource pages: {', '.join(map(str, _source_numbers(right_pages)))}"
            left_chunks = _text_chunks(left_text)
            right_chunks = _text_chunks(right_text)
            count = max(len(left_chunks), len(right_chunks))
            table_data = [[Paragraph(_safe_text(left_name), styles["table_head"]), Paragraph(_safe_text(right_name), styles["table_head"])] ]
            for index in range(count):
                l_text = left_chunks[index] if index < len(left_chunks) else ""
                r_text = right_chunks[index] if index < len(right_chunks) else ""
                table_data.append([Paragraph(_safe_text(l_text), styles["table_body"]), Paragraph(_safe_text(r_text), styles["table_body"])])
            table = LongTable(table_data, colWidths=[doc.width / 2, doc.width / 2], repeatRows=1, splitByRow=1, hAlign="LEFT")
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                ("BOX", (0, 0), (-1, -1), 0.45, colors.HexColor("#cbd5e1")),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#dbe2ea")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]))
            story.append(table)
            story.append(Spacer(1, 5))
    story.append(Spacer(1, 6))
    story.append(Paragraph("A missing entry means it was not found in that saved analysis; it does not establish that coverage is unavailable. Check important differences against the original policy documents.", styles["small"]))
    doc.build(story, onFirstPage=_page_footer, onLaterPages=_page_footer)
    return buffer.getvalue()


def _source_numbers(value: list[Any]) -> list[int]:
    return sorted({page for page in value if type(page) is int and page > 0})


def analysis_report_filename(filename: str) -> str:
    return f"policy-analysis-{_filename_part(filename)}.pdf"


def comparison_report_filename(left_filename: str, right_filename: str) -> str:
    return f"policy-comparison-{_filename_part(left_filename)}-vs-{_filename_part(right_filename)}.pdf"
