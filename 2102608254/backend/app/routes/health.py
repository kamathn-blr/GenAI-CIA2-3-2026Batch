from flask import Blueprint

from app.utils.responses import success_response

health_blueprint = Blueprint("health", __name__)


@health_blueprint.get("/health")
def health_check():
    return success_response({"status": "ok"})
