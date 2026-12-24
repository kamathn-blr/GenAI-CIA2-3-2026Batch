"""Single-operator login for the private local pilot."""
import hmac
import secrets

from flask import Blueprint, current_app, jsonify, redirect, render_template, request, session, url_for

from middleware.security import WindowLimiter

auth_api = Blueprint("auth_api", __name__)
login_limiter = WindowLimiter(limit=5, window=300, capacity=10000)


@auth_api.get("/api/auth/status")
def auth_status():
    configured = bool(current_app.config.get("AUTH_CONFIGURED"))
    return jsonify(success=True, data={"configured": configured,
                                       "authenticated": configured and bool(session.get("authenticated"))})


@auth_api.post("/api/auth/login")
@auth_api.post("/login")
def login():
    if not current_app.config.get("AUTH_CONFIGURED"):
        message = "Set POLICY_ATLAS_SECRET_KEY and POLICY_ATLAS_OPERATOR_PASSWORD in the private .env file."
        if request.path == "/login":
            return render_template("login.html", setup_required=True, error=message), 503
        return jsonify(success=False, message=message), 503
    key = request.remote_addr or "unknown"
    if not login_limiter.allow(key):
        response = jsonify(success=False, message="Too many sign-in attempts. Wait five minutes and retry.")
        response.status_code = 429
        response.headers["Retry-After"] = "300"
        return response
    submitted = request.form.get("password", "") if request.form else ""
    if request.is_json:
        submitted = (request.get_json(silent=True) or {}).get("password", "")
    expected = current_app.config.get("OPERATOR_PASSWORD", "")
    valid = isinstance(submitted, str) and hmac.compare_digest(submitted.encode(), expected.encode())
    if not valid:
        if request.path == "/login":
            return render_template("login.html", setup_required=False,
                                   error="Password was not accepted."), 401
        return jsonify(success=False, message="Password was not accepted."), 401
    session.clear()
    session.permanent = True
    session["authenticated"] = True
    session["policy_record_owner"] = secrets.token_urlsafe(32)
    if request.path == "/login":
        return redirect(url_for("home"))
    return jsonify(success=True, message="Signed in to Policy Atlas.")


@auth_api.post("/api/auth/logout")
@auth_api.post("/logout")
def logout():
    session.clear()
    if request.path == "/logout":
        return redirect(url_for("home"))
    return jsonify(success=True, message="Signed out.")
