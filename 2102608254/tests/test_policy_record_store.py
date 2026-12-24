import pytest

from services.policy_record_store import (
    MAX_RECORD_PAYLOAD_BYTES, PolicyRecordStore, RecordPayloadTooLarge,
)


def test_record_ids_are_distinct_and_payloads_are_copied():
    store = PolicyRecordStore()
    source = {"name": "Example", "details": {"covered": True}}
    first = store.create("browser-a", source)
    second = store.create("browser-a", source)
    source["details"]["covered"] = False
    assert first.record_id != second.record_id
    assert len(first.record_id) >= 32
    assert store.get(first.record_id, "browser-a").payload["details"]["covered"] is True
    retrieved = store.get(first.record_id, "browser-a")
    retrieved.payload["details"]["covered"] = False
    assert store.get(first.record_id, "browser-a").payload["details"]["covered"] is True


def test_records_are_isolated_by_owner_and_can_be_deleted():
    store = PolicyRecordStore()
    record = store.create("browser-a", {"name": "Private"})
    assert store.get(record.record_id, "browser-b") is None
    assert not store.delete(record.record_id, "browser-b")
    assert store.get(record.record_id, "browser-a") is not None
    assert store.delete(record.record_id, "browser-a")
    assert store.get(record.record_id, "browser-a") is None


def test_expiration_and_capacity_eviction():
    now = [100.0]
    store = PolicyRecordStore(ttl_seconds=10, max_records=2, clock=lambda: now[0])
    first = store.create("a", {"n": 1})
    second = store.create("a", {"n": 2})
    third = store.create("a", {"n": 3})
    assert store.get(first.record_id, "a") is None
    assert store.get(second.record_id, "a") is not None
    now[0] = 110.0
    assert store.get(second.record_id, "a") is None
    assert store.get(third.record_id, "a") is None


def test_invalid_store_configuration_and_payload():
    with pytest.raises(ValueError):
        PolicyRecordStore(max_records=0)
    with pytest.raises(ValueError):
        PolicyRecordStore().create("a", [])


def test_store_enforces_shared_serialized_payload_limit():
    store = PolicyRecordStore()
    with pytest.raises(RecordPayloadTooLarge):
        store.create("browser-a", {"text": "x" * MAX_RECORD_PAYLOAD_BYTES})


def test_total_payload_limit_evicts_oldest_and_delete_releases_capacity():
    store = PolicyRecordStore(max_records=10, max_total_payload_bytes=32)
    first = store.create("owner", {"text": "first payload"})
    second = store.create("owner", {"text": "second payload"})
    assert store.get(first.record_id, "owner") is None
    assert store.get(second.record_id, "owner") is not None

    assert store.delete(second.record_id, "owner")
    third = store.create("owner", {"text": "third payload"})
    assert store.get(third.record_id, "owner") is not None


def test_expired_records_release_total_payload_capacity():
    now = [0.0]
    store = PolicyRecordStore(ttl_seconds=5, max_total_payload_bytes=30,
                              clock=lambda: now[0])
    first = store.create("owner", {"text": "first payload"})
    now[0] = 5.0
    second = store.create("owner", {"text": "second payload"})
    assert store.get(first.record_id, "owner") is None
    assert store.get(second.record_id, "owner") is not None
