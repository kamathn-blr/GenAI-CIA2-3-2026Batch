from flask import Flask
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from app.auth import SupabaseJWTVerifier
from app.config import load_config
from app.routes.analysis import analysis_blueprint
from app.routes.assistant import assistant_blueprint
from app.routes.comparison import comparison_blueprint
from app.routes.documents import documents_blueprint
from app.routes.external_api import external_api_blueprint
from app.routes.health import health_blueprint
from app.routes.reports import reports_blueprint
from app.utils.responses import error_response


def create_app(test_config: dict | None = None) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config.from_mapping(load_config())
    if test_config:
        app.config.update(test_config)

    app.extensions["supabase_jwt_verifier"] = SupabaseJWTVerifier(
        app.config.get("SUPABASE_URL", ""),
        app.config.get("SUPABASE_PUBLISHABLE_KEY", ""),
    )
    app.config["MAX_CONTENT_LENGTH"] = app.config["MAX_DOCUMENT_SIZE_BYTES"] + 128 * 1024

    CORS(
        app,
        resources={
            r"/(api|external-api)/*": {
                "origins": app.config["CORS_ORIGINS"],
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization"],
            }
        },
    )
    app.register_blueprint(health_blueprint, url_prefix="/api")
    app.register_blueprint(documents_blueprint, url_prefix="/api/documents")
    app.register_blueprint(analysis_blueprint, url_prefix="/api/documents")
    app.register_blueprint(assistant_blueprint, url_prefix="/api/assistant")
    app.register_blueprint(reports_blueprint, url_prefix="/api/reports")
    app.register_blueprint(comparison_blueprint, url_prefix="/api/comparisons")
    app.register_blueprint(external_api_blueprint, url_prefix="/external-api")
    app.logger.warning(
        "policy_analysis_stage stage=flask_app_created category=none http_status=none",
    )

    @app.errorhandler(HTTPException)
    def handle_http_error(error: HTTPException):
        code = (error.name or "http_error").lower().replace(" ", "_")
        message = error.description
        if error.code == 413:
            message = "The request exceeds the configured upload size limit."
        return error_response(code, message, error.code or 500)

    @app.errorhandler(Exception)
    def handle_unexpected_error(error: Exception):
        app.logger.error("Unhandled application error of type %s", type(error).__name__)
        return error_response("internal_server_error", "An unexpected error occurred.", 500)

    return app
