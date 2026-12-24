from pathlib import Path

from flask import Blueprint, abort, render_template
from jinja2 import ChoiceLoader, FileSystemLoader

from app import app
from routes.pdf_routes import pdf_api
from routes.analysis_routes import analysis_api
from routes.report_routes import reports_api

ROOT = Path(__file__).resolve().parent
app.jinja_loader = ChoiceLoader([
    FileSystemLoader(str(ROOT / "frontend_templates")),
    app.jinja_loader,
])

ui = Blueprint("ui", __name__, static_folder="frontend_assets",
               static_url_path="/ui-assets")
PAGES = {
    "dashboard": "Dashboard",
    "upload": "Upload Policy",
    "analysis": "Policy Analysis",
    "compare": "Compare Policies",
    "ask": "Ask AI",
    "reports": "Reports",
    "history": "Analysis History",
    "terms": "Insurance Glossary",
    "about": "About",
    "settings": "Settings",
}


@ui.get("/workspace/<page>")
def workspace(page):
    if page not in PAGES:
        abort(404)
    return render_template("workspace.html", page=page, title=PAGES[page], pages=PAGES)


@app.context_processor
def navigation():
    return {"pages": PAGES}


app.register_blueprint(ui)
app.register_blueprint(pdf_api)
app.register_blueprint(analysis_api)
app.register_blueprint(reports_api)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000)
