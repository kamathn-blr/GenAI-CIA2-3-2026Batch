"""Local browser request protections and bounded process-local AI rate limits."""
from collections import OrderedDict
from hashlib import sha256
import os
from threading import BoundedSemaphore, Lock
import time
from urllib.parse import urlsplit

from flask import g, jsonify, request, session


class WindowLimiter:
    def __init__(self, limit=60, window=60, capacity=10000, clock=time.monotonic):
        self.limit = limit
        self.window = window
        self.capacity = capacity
        self.clock = clock
        self.entries = OrderedDict()
        self.lock = Lock()

    def allow(self, key):
        now = self.clock()
        with self.lock:
            start, count = self.entries.pop(key, (now, 0))
            if now - start >= self.window:
                start, count = now, 0
            if count >= self.limit:
                self.entries[key] = (start, count)
                return False
            self.entries[key] = (start, count + 1)
            while len(self.entries) > self.capacity:
                self.entries.popitem(last=False)
            return True


AI_PATHS = {"/api/analyze", "/api/compare", "/api/ask",
            "/external-api/analyze", "/external-api/compare",
            "/external-api/ask", "/external-api/explain", "/external-api/report"}
PDF_UPLOAD_PATHS = {
    "/api/pdf/extract", "/api/analyze", "/api/compare",
    "/external-api/pdf/extract", "/external-api/analyze",
    "/external-api/compare", "/external-api/ask", "/external-api/report",
}


def _bounded_env_int(name, default, maximum):
    try:
        value = int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default
    return max(1, min(value, maximum))


def install_security(app):
    limiter = WindowLimiter(
        limit=_bounded_env_int("POLICY_ATLAS_AI_REQUEST_LIMIT", 12, 1000),
        window=_bounded_env_int("POLICY_ATLAS_AI_RATE_WINDOW_SECONDS", 300, 86400),
        capacity=10000)
    ai_semaphore = BoundedSemaphore(
        _bounded_env_int("POLICY_ATLAS_AI_MAX_CONCURRENT", 2, 32))
    upload_semaphore = BoundedSemaphore(
        _bounded_env_int("POLICY_ATLAS_PDF_MAX_CONCURRENT", 2, 8))
    app.extensions["ai_limiter"] = limiter
    app.extensions["ai_semaphore"] = ai_semaphore
    app.extensions["pdf_upload_semaphore"] = upload_semaphore

    @app.before_request
    def protect_browser_requests():
        if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.path.startswith("/api/"):
            origin = request.headers.get("Origin")
            if request.headers.get("Sec-Fetch-Site") == "cross-site":
                return jsonify(success=False, message="Cross-site requests are not allowed."), 403
            if origin:
                try:
                    source = urlsplit(origin)
                    target = urlsplit(request.host_url)
                except ValueError:
                    return jsonify(success=False, message="Invalid origin."), 403
                if (source.scheme, source.netloc) != (target.scheme, target.netloc):
                    return jsonify(success=False, message="Cross-origin requests are not allowed."), 403
        if request.method == "POST" and request.path in AI_PATHS:
            # Authenticate external clients before charging their rate limit.
            if request.path.startswith("/external-api/"):
                from middleware.api_key_auth import require_app_api_key
                failure = require_app_api_key()
                if failure is not None:
                    return failure
            if not ai_semaphore.acquire(blocking=False):
                response = jsonify(success=False,
                                   message="AI service is busy. Try again shortly.")
                response.status_code = 503
                response.headers["Retry-After"] = "5"
                return response
            g.ai_slot_acquired = True
            if request.path.startswith("/external-api/"):
                presented = request.headers.get("X-API-Key", "")
                if not presented:
                    presented = request.headers.get("Authorization", "").partition(" ")[2]
                identity = sha256(presented.strip().encode("utf-8")).hexdigest()
            else:
                identity = session.get("policy_record_owner") or request.remote_addr or "unknown"
            key = (identity, request.path)
            if not limiter.allow(key):
                response = jsonify(success=False, message="Too many AI requests. Try again later.")
                response.status_code = 429
                response.headers["Retry-After"] = str(limiter.window)
                ai_semaphore.release()
                g.ai_slot_acquired = False
                return response
        if request.method == "POST" and request.path in PDF_UPLOAD_PATHS:
            if not upload_semaphore.acquire(blocking=False):
                response = jsonify(success=False,
                                   message="PDF upload processing is busy. Try again shortly.")
                response.status_code = 503
                response.headers["Retry-After"] = "5"
                return response
            g.pdf_upload_slot_acquired = True

    @app.after_request
    def secure_response(response):
        if getattr(g, "ai_slot_acquired", False):
            ai_semaphore.release()
        if getattr(g, "pdf_upload_slot_acquired", False):
            upload_semaphore.release()
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self'; "
            "img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")
        if app.config.get("SESSION_COOKIE_SECURE") and request.is_secure:
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if request.path.startswith(("/api/", "/external-api/")):
            response.headers["Cache-Control"] = "private, no-store"
        return response
