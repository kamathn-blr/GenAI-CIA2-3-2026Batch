import secrets
import os
from pathlib import Path
from datetime import timedelta

from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from dotenv import load_dotenv
from routes.policy_record_routes import policy_records_api
from routes.external_api_routes import external_api
from middleware.security import install_security
from routes.auth_routes import auth_api

load_dotenv(Path(__file__).resolve().with_name(".env"), override=False)


def create_app():
    app = Flask(__name__)
    configured_secret = os.getenv("POLICY_ATLAS_SECRET_KEY", "").strip()
    configured_password = os.getenv("POLICY_ATLAS_OPERATOR_PASSWORD", "").strip()
    app.secret_key = configured_secret or secrets.token_bytes(32)
    https_enabled = os.getenv("POLICY_ATLAS_HTTPS", "").lower() in {"1", "true"}
    app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                      SESSION_COOKIE_SECURE=https_enabled,
                      PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
                      OPERATOR_PASSWORD=configured_password,
                      AUTH_CONFIGURED=(len(configured_secret) >= 32 and
                                       len(configured_password) >= 12),
                      MAX_FORM_MEMORY_SIZE=1024 * 1024, MAX_FORM_PARTS=10)
    # Two 10 MB PDFs plus multipart form framing for policy comparison.
    app.config["MAX_CONTENT_LENGTH"] = 21 * 1024 * 1024
    app.register_blueprint(policy_records_api)
    app.register_blueprint(external_api)
    app.register_blueprint(auth_api)

    @app.before_request
    def require_browser_identity():
        if request.path.startswith("/external-api/") or request.path == "/api/health":
            return None
        if request.path.startswith("/api/") and request.path not in {
                "/api/auth/login", "/api/auth/status"}:
            if not app.config["AUTH_CONFIGURED"]:
                return jsonify(success=False,
                               message="Local operator authentication is not configured."), 503
            if not session.get("authenticated"):
                return jsonify(success=False, message="Sign in to use Policy Atlas."), 401
        if request.path.startswith("/workspace/") and not session.get("authenticated"):
            return redirect(url_for("home"))

    @app.get("/")
    def home():
        if not app.config["AUTH_CONFIGURED"]:
            return render_template("login.html", setup_required=True), 503
        if not session.get("authenticated"):
            return render_template("login.html", setup_required=False)
        return render_template("home.html")

    @app.get("/api/health")
    def health():
        return jsonify(success=True, message="Service is running", data={"status": "ok"})

    # Register request protections after identity checks so unauthenticated
    # browser calls cannot consume the authenticated AI request budget.
    install_security(app)
    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000)
