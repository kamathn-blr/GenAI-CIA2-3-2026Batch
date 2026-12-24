"""Private PDF report downloads for validated policy records."""
from io import BytesIO
import logging

from flask import Blueprint, jsonify, send_file

from routes.policy_record_routes import get_policy_record_owner_id, record_store
from services.report_service import (
    ReportRecordError, build_comparison_report, build_single_policy_report,
    is_valid_record_id,
)

reports_api = Blueprint("reports_api", __name__)
logger = logging.getLogger(__name__)


def _download(record_id, builder):
    if not is_valid_record_id(record_id):
        return jsonify(success=False, message="Invalid policy record ID."), 400
    owner_id = get_policy_record_owner_id()
    record = record_store.get(record_id, owner_id)
    if record is None:
        return jsonify(success=False, message="Policy record not found or unavailable in this browser session."), 404
    try:
        content, filename = builder(record)
        response = send_file(BytesIO(content), mimetype="application/pdf", as_attachment=True,
                             download_name=filename, max_age=0)
        response.headers["Cache-Control"] = "private, no-store"
        record_store.mark_report_generated(record_id, owner_id)
        return response
    except ReportRecordError:
        return jsonify(success=False, message="This policy record cannot be used to generate a report."), 422
    except Exception as exc:
        logger.error("Report generation failed error_type=%s", type(exc).__name__)
        return jsonify(success=False, message="The PDF report could not be generated."), 500


@reports_api.get("/api/reports/policy/<record_id>.pdf")
def download_single_policy_report(record_id):
    return _download(record_id, build_single_policy_report)


@reports_api.get("/api/reports/comparison/<record_id>.pdf")
def download_comparison_report(record_id):
    return _download(record_id, build_comparison_report)
