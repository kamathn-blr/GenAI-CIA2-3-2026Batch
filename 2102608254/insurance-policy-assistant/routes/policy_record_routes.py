"""HTTP API for browser-session-owned temporary policy records."""
import secrets

from flask import Blueprint, jsonify, request, session

from services.policy_record_store import (
    MAX_RECORD_PAYLOAD_BYTES, PolicyRecordStore, RecordPayloadTooLarge,
)

policy_records_api = Blueprint("policy_records_api", __name__)
record_store = PolicyRecordStore()


def get_policy_record_owner_id():
    owner_id = session.get("policy_record_owner")
    if not owner_id:
        owner_id = secrets.token_urlsafe(32)
        session["policy_record_owner"] = owner_id
    return owner_id


def _serialize(record):
    return {"id": record.record_id, "record": record.payload,
            "created_at": record.created_at, "expires_at": record.expires_at}


@policy_records_api.post("/api/policy-records")
def create_policy_record():
    if request.content_length and request.content_length > MAX_RECORD_PAYLOAD_BYTES:
        return jsonify(success=False, message="Policy record exceeds the 2 MB limit."), 413
    raw_payload = request.get_data(cache=True)
    if len(raw_payload) > MAX_RECORD_PAYLOAD_BYTES:
        return jsonify(success=False, message="Policy record exceeds the 2 MB limit."), 413
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify(success=False, message="Send a JSON object as the policy record."), 400
    try:
        record = record_store.create(get_policy_record_owner_id(), payload)
    except RecordPayloadTooLarge:
        return jsonify(success=False, message="Policy record exceeds the 2 MB limit."), 413
    except (TypeError, ValueError):
        return jsonify(success=False, message="The policy record could not be stored."), 400
    response = jsonify(success=True, message="Policy record created.", data=_serialize(record))
    response.status_code = 201
    return response


@policy_records_api.get("/api/policy-records/<record_id>")
def get_policy_record(record_id):
    record = record_store.get(record_id, get_policy_record_owner_id())
    if record is None:
        return jsonify(success=False, message="Policy record not found."), 404
    return jsonify(success=True, message="Policy record retrieved.", data=_serialize(record))


@policy_records_api.get("/api/policy-records")
def list_policy_records():
    records = record_store.list_for_owner(get_policy_record_owner_id())
    data = [{"id": r.record_id, "filename": r.payload.get("filename", "Analysed policy"),
             "created_at": r.created_at, "expires_at": r.expires_at} for r in records]
    return jsonify(success=True, message="Available analysed policies.", data=data)


@policy_records_api.get("/api/activity")
def list_activity():
    records = record_store.list_for_owner(
        get_policy_record_owner_id(), record_types=("analysis", "comparison"))
    items = []
    for record in reversed(records):
        payload = record.payload
        if record.record_type == "comparison":
            filename = " vs ".join(
                str(payload.get(key, {}).get("filename", "Policy"))
                for key in ("policy_a", "policy_b"))
        else:
            filename = payload.get("filename", "Analysed policy")
        items.append({"id": record.record_id, "type": record.record_type,
                      "filename": filename, "age_seconds": record_store.age_seconds(record),
                      "reports_generated": record.reports_generated})
    response = jsonify(success=True, data=items)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@policy_records_api.delete("/api/policy-records/<record_id>")
def delete_policy_record(record_id):
    if not record_store.delete(record_id, get_policy_record_owner_id()):
        return jsonify(success=False, message="Policy record not found."), 404
    return jsonify(success=True, message="Policy record deleted.")
