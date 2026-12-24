import logging
import os
from pathlib import Path
from uuid import UUID

from dotenv import load_dotenv
from flask import Flask, jsonify, make_response, request
from postgrest import APIError
from supabase import Client, create_client


load_dotenv(Path(__file__).with_name(".env"), override=False)
logger = logging.getLogger("campusconnect.api")
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

app = Flask(__name__)
DEFAULT_ORIGINS = {
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:3000", "http://127.0.0.1:3000",
}
CONFIGURED_ORIGINS = {
    origin.strip().rstrip("/")
    for origin in os.getenv("FRONTEND_ORIGINS", "").split(",")
    if origin.strip()
}


@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin", "").rstrip("/")
    if origin in DEFAULT_ORIGINS | CONFIGURED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
    return response


def get_db() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise RuntimeError("Database is not configured")
    # Each request owns its client so applying a user's JWT cannot leak to another request.
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def authenticate(client: Client):
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None, (jsonify(detail="Authentication required. Send Authorization: Bearer <access_token>"), 401, {"WWW-Authenticate": "Bearer"})
    token = token.strip()
    try:
        user = client.auth.get_user(token).user
        if user is None:
            raise ValueError("No authenticated user returned")
        client.postgrest.auth(token)
        return user, None
    except Exception:
        return None, (jsonify(detail="Invalid or expired access token"), 401, {"WWW-Authenticate": "Bearer"})


def db_error(exc: APIError):
    logger.exception("Supabase request failed: %s", getattr(exc, "message", str(exc)))
    return jsonify(detail="Database request failed"), 500


def count_participants(client: Client, event_id: str) -> int:
    result = (client.table("registrations").select("id", count="exact", head=True)
              .eq("event_id", event_id).execute())
    return result.count or 0


def with_participant_count(client: Client, event: dict) -> dict:
    return {**event, "participant_count": count_participants(client, str(event["id"]))}


def parse_uuid(value):
    try:
        return str(UUID(value))
    except (TypeError, ValueError, AttributeError):
        return None


def preflight():
    return make_response("", 204)


@app.get("/")
def root():
    return jsonify(service="CampusConnect API", endpoints=[
        "GET /api/events", "GET /api/events/<event_id>",
        "POST /api/registrations", "GET /api/me/registrations",
        "GET /api/events/<event_id>/registrations",
    ])


@app.route("/api/events", methods=["GET", "OPTIONS"])
def list_events():
    if request.method == "OPTIONS":
        return preflight()
    try:
        client = get_db()
        result = client.table("events").select("id,title,timestamp,capacity").order("timestamp").execute()
        return jsonify([with_participant_count(client, event) for event in result.data])
    except RuntimeError:
        return jsonify(detail="The database is not configured"), 503
    except APIError as exc:
        return db_error(exc)


@app.route("/api/events/<event_id>", methods=["GET", "OPTIONS"])
def get_event(event_id):
    if request.method == "OPTIONS":
        return preflight()
    event_uuid = parse_uuid(event_id)
    if not event_uuid:
        return jsonify(detail="Invalid event ID"), 422
    try:
        client = get_db()
        result = (client.table("events").select("id,title,timestamp,capacity")
                  .eq("id", event_uuid).maybe_single().execute())
        if not result.data:
            return jsonify(detail="Event not found"), 404
        return jsonify(with_participant_count(client, result.data))
    except RuntimeError:
        return jsonify(detail="The database is not configured"), 503
    except APIError as exc:
        return db_error(exc)


@app.route("/api/registrations", methods=["POST", "OPTIONS"])
def create_registration():
    if request.method == "OPTIONS":
        return preflight()
    payload = request.get_json(silent=True)
    event_id = parse_uuid(payload.get("event_id")) if isinstance(payload, dict) else None
    if not event_id:
        return jsonify(detail="A valid event_id is required"), 422
    try:
        client = get_db()
        user, auth_error = authenticate(client)
        if auth_error:
            return auth_error
        event = (client.table("events").select("id,capacity").eq("id", event_id)
                 .maybe_single().execute())
        if not event.data:
            return jsonify(detail="Event not found"), 404
        existing = (client.table("registrations").select("id").eq("event_id", event_id)
                    .eq("student_id", str(user.id)).limit(1).execute())
        if existing.data:
            return jsonify(detail="Already registered for this event"), 409
        capacity = event.data.get("capacity")
        if capacity is not None and count_participants(client, event_id) >= int(capacity):
            return jsonify(detail="Event is full"), 409
        result = client.table("registrations").insert({
            "event_id": event_id, "student_id": str(user.id),
        }).execute()
        registration = result.data[0] if result.data else {
            "event_id": event_id, "student_id": str(user.id),
        }
        return jsonify(registration), 201
    except RuntimeError:
        return jsonify(detail="The database is not configured"), 503
    except APIError as exc:
        if getattr(exc, "code", None) == "23505":
            return jsonify(detail="Already registered for this event"), 409
        return db_error(exc)
    except (TypeError, ValueError, KeyError):
        logger.exception("Invalid event capacity configuration")
        return jsonify(detail="Invalid event capacity configuration"), 500


@app.route("/api/me/registrations", methods=["GET", "OPTIONS"])
def my_registrations():
    if request.method == "OPTIONS":
        return preflight()
    try:
        client = get_db()
        user, auth_error = authenticate(client)
        if auth_error:
            return auth_error
        result = (client.table("registrations").select("id,createdAt,events(title,timestamp)")
                  .eq("student_id", str(user.id)).order("createdAt", desc=True).execute())
        return jsonify(result.data)
    except RuntimeError:
        return jsonify(detail="The database is not configured"), 503
    except APIError as exc:
        return db_error(exc)


@app.route("/api/events/<event_id>/registrations", methods=["GET", "OPTIONS"])
def event_registrations(event_id):
    if request.method == "OPTIONS":
        return preflight()
    event_uuid = parse_uuid(event_id)
    if not event_uuid:
        return jsonify(detail="Invalid event ID"), 422
    try:
        client = get_db()
        user, auth_error = authenticate(client)
        if auth_error:
            return auth_error
        event = client.table("events").select("organiser_id").eq("id", event_uuid).maybe_single().execute()
        if not event.data:
            return jsonify(detail="Event not found"), 404
        if str(event.data.get("organiser_id")) != str(user.id):
            return jsonify(detail="Only the event organiser can view attendees"), 403
        result = (client.table("registrations").select("id,createdAt,student:users(email,role)")
                  .eq("event_id", event_uuid).order("createdAt").execute())
        return jsonify(result.data)
    except RuntimeError:
        return jsonify(detail="The database is not configured"), 503
    except APIError as exc:
        return db_error(exc)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "8000")), debug=False)
