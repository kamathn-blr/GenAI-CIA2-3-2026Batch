"""Call the external API. Set APP_API_KEY in your shell before running."""
import os
import sys

import requests


def main():
    if len(sys.argv) != 2 or not os.path.isfile(sys.argv[1]):
        raise SystemExit("Usage: python examples/call_api.py path/to/policy.pdf")
    key = os.getenv("APP_API_KEY", "").strip()
    if not key:
        raise SystemExit("Set APP_API_KEY securely in this shell first.")
    base = os.getenv("POLICY_ATLAS_URL", "http://127.0.0.1:5000").rstrip("/")
    headers = {"X-API-Key": key}
    with open(sys.argv[1], "rb") as document:
        response = requests.post(base + "/external-api/analyze", headers=headers,
                                 files={"file": (os.path.basename(sys.argv[1]), document, "application/pdf")},
                                 timeout=600)
    print("HTTP", response.status_code)
    if response.ok:
        print("Analysis completed.")
    else:
        print("Request failed. Check server configuration and input.")


if __name__ == "__main__":
    main()
