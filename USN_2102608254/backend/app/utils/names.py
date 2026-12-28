import re

def original_filename(value: str | None) -> str:
    """Keep a display name without allowing path traversal or control characters."""
    value = value or "policy.pdf"
    value = value.replace("\\", "/").split("/")[-1]
    return re.sub(r"[^A-Za-z0-9._ -]", "_", value)[:180] or "policy.pdf"
