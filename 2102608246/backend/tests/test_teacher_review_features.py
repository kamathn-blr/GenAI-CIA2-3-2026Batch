"""Tests covering every requirement from the university teacher review.

Covers:
1. Unregistered email addresses added during group creation & after creation
   are immediately visible as members, selectable in expense splits, and seamlessly
   linked when that person later registers or signs in with Google.
2. Name-only guest members ("Ajay") and updating guest name/email.
3. Member removal impact inspection & atomic reassign-and-remove (including merging
   allocations when target member is already in the same expense) preserving zero-sum ledger.
4. AI / Magic Add matching against unregistered email prefixes and returning unmatched
   names ("Ajay") instead of silently dropping them, plus graceful fallback on Gemini errors.
"""
from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient

from app.services.ai_service import AiServiceError, parse_expense_deterministic
from tests.conftest import register_and_auth


def test_unregistered_email_visible_splittable_and_claimed_on_register(client: TestClient):
    teacher = register_and_auth(client, "Navaneeth Sir", "navaneeth_tr@slateapp.org", currency="INR")

    grp_resp = client.post(
        "/api/groups",
        headers=teacher["headers"],
        json={
            "name": "Travel",
            "category": "Travel",
            "default_currency": "INR",
            "member_emails": ["shaurya.unreg@gmail.com"],
        },
    )
    assert grp_resp.status_code == 201, grp_resp.text
    grp = grp_resp.json()
    gid = grp["id"]

    # Unregistered email MUST immediately appear in group members & invite_links
    assert grp["member_count"] == 2
    assert "shaurya.unreg@gmail.com" in grp["added_unregistered_emails"]
    assert len(grp["invite_links"]) == 1
    assert grp["invite_links"][0]["invite_url"].startswith("http")

    placeholder_member = next(m for m in grp["members"] if m["email"] == "shaurya.unreg@gmail.com")
    assert placeholder_member["is_placeholder"] is True
    assert placeholder_member["is_guest"] is False
    placeholder_uid = placeholder_member["user_id"]

    # Cannot log into placeholder account before registering
    login_attempt = client.post(
        "/api/auth/login",
        json={"email": "shaurya.unreg@gmail.com", "password": "SomePassword123!"},
    )
    assert login_attempt.status_code == 401
    assert "claim" in login_attempt.json()["detail"].lower()

    # Teacher can split an expense immediately with the unregistered email member
    exp = client.post(
        "/api/expenses",
        headers=teacher["headers"],
        json={
            "group_id": gid,
            "title": "Tea",
            "category": "Food",
            "amount": "200.00",
            "currency": "INR",
            "paid_by_id": teacher["user"]["id"],
            "split_method": "equal",
            "allocations": [
                {"user_id": teacher["user"]["id"]},
                {"user_id": placeholder_uid},
            ],
        },
    )
    assert exp.status_code == 201, exp.text

    # Now Shaurya registers with that exact email -> placeholder upgrades in-place!
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Shaurya Jha",
            "email": "shaurya.unreg@gmail.com",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
            "country": "IN",
            "preferred_currency": "INR",
        },
    )
    assert reg.status_code == 201, reg.text
    shaurya_data = reg.json()
    assert shaurya_data["user"]["id"] == placeholder_uid
    assert shaurya_data["user"]["is_placeholder"] is False

    shaurya_headers = {"Authorization": f"Bearer {shaurya_data['access_token']}"}
    # Shaurya immediately sees the group, expense, and exact balance (-100.00 INR)
    bal = client.get(f"/api/groups/{gid}/balances", headers=shaurya_headers)
    assert bal.status_code == 200
    inr_ledger = bal.json()["ledgers"][0]
    shaurya_bal = next(b for b in inr_ledger["member_balances"] if b["user_id"] == placeholder_uid)
    assert shaurya_bal["net_balance_minor"] == -10000
    assert inr_ledger["explanation"]["reconciles_to_zero"] is True


def test_add_guest_edit_member_and_reassign_and_remove_merges_allocations(client: TestClient):
    owner = register_and_auth(client, "Owner TR", "owner_rr@slateapp.org", currency="INR")
    bob = register_and_auth(client, "Bob TR", "bob_rr@slateapp.org", currency="INR")

    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={
            "name": "Campus Crew",
            "category": "Travel",
            "default_currency": "INR",
            "member_emails": ["bob_rr@slateapp.org"],
        },
    ).json()
    gid = grp["id"]
    bob_inv = client.get("/api/groups/invitations/mine", headers=bob["headers"]).json()["invitations"][0]
    client.post(f"/api/groups/invitations/by-id/{bob_inv['id']}/accept", headers=bob["headers"])

    # Add name-only guest "Ajay" directly (no email)
    add_guest = client.post(
        f"/api/groups/{gid}/members",
        headers=owner["headers"],
        json={"full_name": "Ajay", "role": "member"},
    )
    assert add_guest.status_code == 201, add_guest.text
    assert add_guest.json()["member_status"] == "added_guest"
    ajay = add_guest.json()["member"]
    ajay_id = ajay["user_id"]
    assert ajay["is_placeholder"] is True
    assert ajay["is_guest"] is True

    # Edit guest Ajay -> rename and attach real email
    upd = client.patch(
        f"/api/groups/{gid}/members/{ajay_id}",
        headers=owner["headers"],
        json={"full_name": "Ajay Kumar", "email": "ajay.kumar@college.edu"},
    )
    assert upd.status_code == 200, upd.text
    ajay_upd = next(m for m in upd.json()["members"] if m["user_id"] == ajay_id)
    assert ajay_upd["full_name"] == "Ajay Kumar"
    assert ajay_upd["email"] == "ajay.kumar@college.edu"

    # Create an expense of 300 INR paid by Ajay, split equally among Owner, Bob, and Ajay (100 each)
    exp = client.post(
        "/api/expenses",
        headers=owner["headers"],
        json={
            "group_id": gid,
            "title": "Snacks",
            "category": "Food",
            "amount": "300.00",
            "currency": "INR",
            "paid_by_id": ajay_id,
            "split_method": "equal",
            "allocations": [
                {"user_id": owner["user"]["id"]},
                {"user_id": bob["user"]["id"]},
                {"user_id": ajay_id},
            ],
        },
    )
    assert exp.status_code == 201, exp.text

    # Impact endpoint accurately reports unsettled balance & expense involvement
    impact = client.get(f"/api/groups/{gid}/members/{ajay_id}/impact", headers=owner["headers"])
    assert impact.status_code == 200
    assert impact.json()["has_unsettled_balance"] is True
    assert impact.json()["can_remove_directly"] is False
    assert impact.json()["expense_count"] == 1
    assert impact.json()["paid_expense_count"] == 1

    # Direct removal blocked with clear 409 message mentioning reassign / settle
    del_blocked = client.delete(f"/api/groups/{gid}/members/{ajay_id}", headers=owner["headers"])
    assert del_blocked.status_code == 409
    assert "reassign" in del_blocked.json()["detail"].lower()

    # Reassign Ajay's bills to Bob and remove Ajay (merges Ajay's 100 share into Bob's 100 share = 200!)
    reassign = client.post(
        f"/api/groups/{gid}/members/{ajay_id}/reassign-and-remove",
        headers=owner["headers"],
        json={"target_user_id": bob["user"]["id"], "remove_after": True},
    )
    assert reassign.status_code == 200, reassign.text
    assert reassign.json()["reassigned_expenses"] == 1
    remaining_ids = {m["user_id"] for m in reassign.json()["members"]}
    assert ajay_id not in remaining_ids

    # Ledger MUST reconcile cleanly to zero: Bob paid 300, share 200 -> net +100; Owner net -100
    bal = client.get(f"/api/groups/{gid}/balances", headers=owner["headers"]).json()
    inr = bal["ledgers"][0]
    assert inr["explanation"]["reconciles_to_zero"] is True
    net_by_id = {b["user_id"]: b["net_balance_minor"] for b in inr["member_balances"]}
    assert net_by_id[bob["user"]["id"]] == 10000
    assert net_by_id[owner["user"]["id"]] == -10000

    # Merged equal-split expense MUST have switched to 'exact' so later edits preserve 200 / 100 shares
    exp_after = client.get(f"/api/expenses/{exp.json()['id']}", headers=owner["headers"]).json()
    assert exp_after["split_method"] == "exact"
    shares_after = {a["user_id"]: a["share_minor"] for a in exp_after["allocations"]}
    assert shares_after[bob["user"]["id"]] == 20000
    assert shares_after[owner["user"]["id"]] == 10000


def test_deterministic_parser_and_magic_add_fallback_match_unregistered_email_and_flag_unmatched(client: TestClient):
    # Unit test deterministic parser directly with the teacher's exact prompt!
    members = [
        {"id": 1, "full_name": "Navaneeth", "username": "navaneeth", "email": "nav@uni.edu", "email_prefix": "nav", "is_unregistered": False},
        {"id": 2, "full_name": "Shaurya Jha", "username": None, "email": "shaurya.jha07@gmail.com", "email_prefix": "shaurya.jha07", "is_unregistered": True},
    ]
    parsed = parse_expense_deterministic(
        "Spent 200 for tea between Ajay, Shaurya etc",
        current_user_id=1,
        default_currency="INR",
        members=members,
    )
    assert parsed["amount"] == "200.00"
    assert parsed["currency"] == "INR"
    assert "Tea" in parsed["title"]
    assert 2 in parsed["participant_ids"]
    assert "Ajay" in parsed["unmatched_names"]
    assert parsed["used_fallback"] is True

    # Integration test: /api/ai/parse-expense falls back gracefully on transient Gemini 503
    teacher = register_and_auth(client, "Teacher Fallback", "teacher_fb@slateapp.org", currency="INR")
    grp = client.post(
        "/api/groups",
        headers=teacher["headers"],
        json={
            "name": "Tea Group",
            "category": "Dining",
            "default_currency": "INR",
            "member_emails": ["shaurya.jha99@gmail.com"],
        },
    ).json()
    gid = grp["id"]
    shaurya_uid = next(m["user_id"] for m in grp["members"] if m["email"] == "shaurya.jha99@gmail.com")

    with patch(
        "app.routers.ai.parse_expense_text_with_ai",
        side_effect=AiServiceError("Gemini busy", status_code=503),
    ):
        resp = client.post(
            "/api/ai/parse-expense",
            headers=teacher["headers"],
            json={"group_id": gid, "text": "Spent 200 for tea between Ajay, Shaurya"},
        )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["amount"] == "200.00"
    assert shaurya_uid in data["participant_ids"]
    assert "Ajay" in data["unmatched_names"]
    assert data["used_fallback"] is True


def test_deterministic_parser_includes_me_and_update_member_revokes_stale_invite(client: TestClient):
    members = [
        {"id": 1, "full_name": "Navaneeth", "username": "navaneeth", "email": "nav@uni.edu", "email_prefix": "nav", "is_unregistered": False},
        {"id": 2, "full_name": "Shaurya Jha", "username": None, "email": "shaurya.jha07@gmail.com", "email_prefix": "shaurya.jha07", "is_unregistered": True},
    ]
    parsed = parse_expense_deterministic(
        "Spent 200 for tea between me, Ajay, Shaurya",
        current_user_id=1,
        default_currency="INR",
        members=members,
    )
    assert 1 in parsed["participant_ids"]
    assert 2 in parsed["participant_ids"]
    assert "Ajay" in parsed["unmatched_names"]

    # Updating an unregistered member's email should revoke the stale pending invite
    owner = register_and_auth(client, "Email Fix Owner", "emailfix_owner@slateapp.org", currency="INR")
    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={
            "name": "Invite Cleanup",
            "category": "Travel",
            "default_currency": "INR",
            "member_emails": ["old.email@example.com"],
        },
    ).json()
    gid = grp["id"]
    unreg_uid = next(m["user_id"] for m in grp["members"] if m["email"] == "old.email@example.com")

    upd = client.patch(
        f"/api/groups/{gid}/members/{unreg_uid}",
        headers=owner["headers"],
        json={"full_name": "Updated Friend", "email": "new.email@example.com"},
    )
    assert upd.status_code == 200, upd.text
    pending_emails = [inv["invited_email"] for inv in upd.json()["pending_invitations"]]
    assert "old.email@example.com" not in pending_emails
    assert "new.email@example.com" in pending_emails
