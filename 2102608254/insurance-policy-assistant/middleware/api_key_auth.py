"""Authentication hook for server-to-server API blueprints."""
import hmac
import ipaddress
import os

from flask import jsonify, request


def require_app_api_key():
    """Require both a valid API key and a loopback client for the local pilot."""
    try:
        source = ipaddress.ip_address(request.remote_addr or "")
        if not source.is_loopback:
            return jsonify(success=False, message="External API is available only from this machine."), 403
    except ValueError:
        return jsonify(success=False, message="External API is available only from this machine."), 403

    expected = os.getenv("APP_API_KEY", "").strip()
    if not expected:
        return jsonify(success=False, message="External API authentication is not configured."), 503

    api_key = request.headers.get("X-API-Key", "").strip()
    authorization = request.headers.get("Authorization", "")
    scheme, separator, bearer = authorization.partition(" ")
    bearer = bearer.strip() if separator and scheme.lower() == "bearer" else ""
    supplied = api_key or bearer
    if (authorization and not bearer) or (api_key and bearer and api_key != bearer):
        supplied = ""
    if not supplied or not hmac.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8")):
        response = jsonify(success=False, message="Valid API key authentication is required.")
        response.status_code = 401
        response.headers["WWW-Authenticate"] = "Bearer"
        return response
    return None
