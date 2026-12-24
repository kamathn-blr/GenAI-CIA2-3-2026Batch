"""Bounded, process-local storage for temporary policy records."""
from collections import OrderedDict
from copy import deepcopy
from dataclasses import dataclass, replace
import json
import secrets
import threading
import time


DEFAULT_TTL_SECONDS = 30 * 60
DEFAULT_MAX_RECORDS = 500
MAX_RECORD_PAYLOAD_BYTES = 2 * 1024 * 1024
DEFAULT_MAX_TOTAL_PAYLOAD_BYTES = 64 * 1024 * 1024


class RecordPayloadTooLarge(ValueError):
    """Raised when a serialized policy record exceeds the shared size limit."""


@dataclass(frozen=True)
class PolicyRecord:
    record_id: str
    owner_id: str
    payload: dict
    record_type: str
    created_at: float
    expires_at: float
    reports_generated: int = 0


class PolicyRecordStore:
    def __init__(self, ttl_seconds=DEFAULT_TTL_SECONDS, max_records=DEFAULT_MAX_RECORDS,
                 max_total_payload_bytes=DEFAULT_MAX_TOTAL_PAYLOAD_BYTES,
                 clock=time.monotonic):
        if ttl_seconds <= 0 or max_records <= 0 or max_total_payload_bytes <= 0:
            raise ValueError("ttl_seconds, max_records and total payload limit must be positive")
        self.ttl_seconds = ttl_seconds
        self.max_records = max_records
        self.max_total_payload_bytes = max_total_payload_bytes
        self._clock = clock
        self._records = OrderedDict()
        self._record_sizes = {}
        self._payload_bytes = 0
        self._lock = threading.RLock()

    def _purge_expired(self, now):
        for record_id, record in list(self._records.items()):
            if record.expires_at <= now:
                del self._records[record_id]
                self._payload_bytes -= self._record_sizes.pop(record_id, 0)

    def _evict_oldest(self):
        record_id, _record = self._records.popitem(last=False)
        self._payload_bytes -= self._record_sizes.pop(record_id, 0)

    def create(self, owner_id, payload, record_type="generic"):
        if not owner_id:
            raise ValueError("owner_id is required")
        if not isinstance(payload, dict):
            raise ValueError("payload must be an object")
        if record_type not in {"generic", "analysis", "comparison"}:
            raise ValueError("record_type is invalid")
        try:
            payload_bytes = len(json.dumps(
                payload, ensure_ascii=False, separators=(",", ":"),
                allow_nan=False).encode("utf-8"))
        except (TypeError, ValueError) as exc:
            raise ValueError("payload must contain JSON-compatible values") from exc
        if payload_bytes > MAX_RECORD_PAYLOAD_BYTES:
            raise RecordPayloadTooLarge("Policy record exceeds the 2 MB limit.")
        if payload_bytes > self.max_total_payload_bytes:
            raise RecordPayloadTooLarge("Policy record exceeds the total temporary storage limit.")
        now = self._clock()
        with self._lock:
            self._purge_expired(now)
            while (len(self._records) >= self.max_records or
                   self._payload_bytes + payload_bytes > self.max_total_payload_bytes):
                self._evict_oldest()
            record_id = secrets.token_urlsafe(32)
            while record_id in self._records:
                record_id = secrets.token_urlsafe(32)
            record = PolicyRecord(record_id, owner_id, deepcopy(payload), record_type, now,
                                  now + self.ttl_seconds)
            self._records[record_id] = record
            self._record_sizes[record_id] = payload_bytes
            self._payload_bytes += payload_bytes
            return record

    def get(self, record_id, owner_id):
        now = self._clock()
        with self._lock:
            self._purge_expired(now)
            record = self._records.get(record_id)
            if record is None or record.owner_id != owner_id:
                return None
            return PolicyRecord(record.record_id, record.owner_id, deepcopy(record.payload),
                                record.record_type,
                                record.created_at, record.expires_at, record.reports_generated)

    def list_for_owner(self, owner_id, record_types=("analysis",)):
        now = self._clock()
        with self._lock:
            self._purge_expired(now)
            return [PolicyRecord(r.record_id, r.owner_id, deepcopy(r.payload),
                                 r.record_type, r.created_at, r.expires_at, r.reports_generated)
                    for r in self._records.values() if r.owner_id == owner_id
                    and r.record_type in record_types]

    def age_seconds(self, record):
        return max(0, int(self._clock() - record.created_at))

    def mark_report_generated(self, record_id, owner_id):
        with self._lock:
            self._purge_expired(self._clock())
            record = self._records.get(record_id)
            if record is not None and record.owner_id == owner_id:
                self._records[record_id] = replace(
                    record, reports_generated=record.reports_generated + 1)

    def delete(self, record_id, owner_id):
        now = self._clock()
        with self._lock:
            self._purge_expired(now)
            record = self._records.get(record_id)
            if record is None or record.owner_id != owner_id:
                return False
            del self._records[record_id]
            self._payload_bytes -= self._record_sizes.pop(record_id, 0)
            return True
