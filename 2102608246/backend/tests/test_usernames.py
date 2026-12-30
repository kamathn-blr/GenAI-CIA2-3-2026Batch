"""Tests for unique @usernames, availability checks, profile updates, and @username invitations."""
from __future__ import annotations

from tests.conftest import register_and_auth


def test_username_registration_validation_and_uniqueness(client):
    # Custom username on registration
    r1 = client.post(
        "/api/auth/register",
        json={
            "full_name": "Shaurya Jha",
            "username": "@Shaurya_07",
            "email": "shaurya_u1@slateapp.org",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
            "country": "IN",
            "preferred_currency": "INR",
        },
    )
    assert r1.status_code == 201, r1.text
    assert r1.json()["user"]["username"] == "shaurya_07"

    # Availability endpoint confirms taken
    chk_taken = client.get("/api/users/username-available?username=shaurya_07").json()
    assert chk_taken["available"] is False

    # Availability endpoint confirms free
    chk_free = client.get("/api/users/username-available?username=priya.trip").json()
    assert chk_free["available"] is True

    # Reserved username rejected
    chk_res = client.get("/api/users/username-available?username=admin").json()
    assert chk_res["available"] is False

    # Duplicate username rejected with 409
    r_dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Other Person",
            "username": "shaurya_07",
            "email": "other_u1@slateapp.org",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
            "country": "IN",
            "preferred_currency": "INR",
        },
    )
    assert r_dup.status_code == 409

    # Auto-generated username avoids collision
    r_auto1 = register_and_auth(client, "Alex One", "alex@alpha.org")
    r_auto2 = register_and_auth(client, "Alex Two", "alex@beta.org")
    assert r_auto1["user"]["username"] == "alex"
    assert r_auto2["user"]["username"] == "alex_2"


def test_update_username_and_invite_by_username_requires_approval(client):
    owner = register_and_auth(client, "Owner", "owner_un@slateapp.org", currency="INR")
    rahul = register_and_auth(client, "Rahul", "rahul_un@slateapp.org", currency="INR")
    priya = register_and_auth(client, "Priya", "priya_un@slateapp.org", currency="INR")

    # Rahul sets a custom unique handle
    upd = client.put(
        "/api/users/me",
        headers=rahul["headers"],
        json={"username": "rahul_travels"},
    )
    assert upd.status_code == 200
    assert upd.json()["username"] == "rahul_travels"

    # Priya cannot steal Rahul's username
    steal = client.put(
        "/api/users/me",
        headers=priya["headers"],
        json={"username": "rahul_travels"},
    )
    assert steal.status_code == 409

    # Owner creates group mixing @username (Rahul) and email (Priya)
    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={
            "name": "Manali Trip",
            "category": "Travel",
            "default_currency": "INR",
            "member_identifiers": ["@rahul_travels", "priya_un@slateapp.org"],
        },
    )
    assert grp.status_code == 201, grp.text
    gid = grp.json()["id"]

    # Neither Rahul nor Priya is forcibly added before accepting
    assert client.get(f"/api/groups/{gid}", headers=rahul["headers"]).status_code == 403
    assert client.get(f"/api/groups/{gid}", headers=priya["headers"]).status_code == 403

    # Rahul accepts his pending invite and sees group members with @username
    r_invs = client.get("/api/groups/invitations/mine", headers=rahul["headers"]).json()["invitations"]
    assert len(r_invs) == 1
    assert client.post(f"/api/groups/invitations/by-id/{r_invs[0]['id']}/accept", headers=rahul["headers"]).status_code == 200

    details = client.get(f"/api/groups/{gid}", headers=rahul["headers"]).json()
    usernames_in_group = {m["username"] for m in details["members"]}
    assert "rahul_travels" in usernames_in_group


def test_invite_existing_group_member_by_username_without_at_sign(client):
    owner = register_and_auth(client, "Owner Two", "owner2_un@slateapp.org")
    sam = register_and_auth(client, "Sam", "sam_un@slateapp.org")
    client.put("/api/users/me", headers=sam["headers"], json={"username": "sam_k"})

    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={"name": "Cafe Squad", "category": "Dining", "default_currency": "USD"},
    ).json()

    inv = client.post(
        f"/api/groups/{grp['id']}/members",
        headers=owner["headers"],
        json={"identifier": "sam_k", "role": "member"},
    )
    assert inv.status_code == 201
    assert client.get(f"/api/groups/{grp['id']}", headers=sam["headers"]).status_code == 403
    sam_invs = client.get("/api/groups/invitations/mine", headers=sam["headers"]).json()["invitations"]
    assert len(sam_invs) == 1
