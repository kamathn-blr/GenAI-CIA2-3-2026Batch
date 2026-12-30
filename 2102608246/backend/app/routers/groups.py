"""Group management, membership permissions, invitations, and activity history endpoints."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.core.deps import (
    get_current_user,
    require_group_admin,
    require_group_membership,
    require_group_owner,
    require_scope,
)
from app.core.security import generate_invite_token, hash_invite_token
from app.database import get_db
from app.models.entities import (
    ActivityLog,
    Expense,
    ExpenseAllocation,
    ExpenseParticipant,
    Group,
    GroupMember,
    Invitation,
    Settlement,
    User,
)
from app.schemas.api import (
    AddMemberRequest,
    CreateInvitationRequest,
    GROUP_CATEGORIES,
    GroupCreateRequest,
    GroupUpdateRequest,
    ReassignMemberRequest,
    UpdateMemberRequest,
)
from app.services.activity import log_activity, notify_group_members, notify_users
from app.services.email_service import send_group_invitation_email
from app.services.guests import (
    create_placeholder_user,
    is_guest_email,
    looks_like_email,
)
from app.services.balance_engine import (
    LedgerExpense,
    LedgerSettlement,
    compute_currency_balances,
)
from app.services.money import MoneyValidationError, from_minor_units, normalize_currency

router = APIRouter(prefix="/api/groups", tags=["Groups"])


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _build_group_payload(
    group: Group,
    viewer_id: int,
    memberships: list[GroupMember],
    users_map: dict[int, User],
    exp_rows: list[Expense],
    stl_rows: list[Settlement],
    invites: list[Invitation] | None = None,
) -> dict:
    member_ids = [m.user_id for m in memberships]
    viewer_role = next((m.role for m in memberships if m.user_id == viewer_id), "member")

    spend_by_currency: dict[str, int] = defaultdict(int)
    for e in exp_rows:
        spend_by_currency[e.currency] += e.amount_minor

    ledger_expenses = [
        LedgerExpense(
            expense_id=e.id,
            currency=e.currency,
            amount_minor=e.amount_minor,
            paid_by_id=e.paid_by_id,
            allocations=[(a.user_id, a.share_minor) for a in e.allocations],
        )
        for e in exp_rows
    ]
    ledger_settlements = [
        LedgerSettlement(
            settlement_id=s.id,
            currency=s.currency,
            from_user_id=s.from_user_id,
            to_user_id=s.to_user_id,
            amount_minor=s.amount_minor,
            status=s.status,
        )
        for s in stl_rows
    ]
    balances = compute_currency_balances(member_ids, ledger_expenses, ledger_settlements)
    user_net_by_currency: dict[str, dict] = {}
    for cur, member_bals in balances.items():
        mine = next((b for b in member_bals if b.user_id == viewer_id), None)
        if mine:
            user_net_by_currency[cur] = {
                "net_balance_minor": mine.net_balance_minor,
                "net_balance": from_minor_units(mine.net_balance_minor, cur),
                "currency": cur,
            }

    members_out = [
        {
            "user_id": m.user_id,
            "role": m.role,
            "joined_at": m.joined_at,
            "full_name": users_map[m.user_id].full_name if m.user_id in users_map else f"User {m.user_id}",
            "username": users_map[m.user_id].username if m.user_id in users_map else None,
            "email": users_map[m.user_id].email if m.user_id in users_map else "",
            "is_placeholder": bool(getattr(users_map[m.user_id], "is_placeholder", False)) if m.user_id in users_map else False,
            "is_guest": is_guest_email(users_map[m.user_id].email) if m.user_id in users_map else False,
            "avatar_url": users_map[m.user_id].avatar_url if m.user_id in users_map else None,
            "upi_id": getattr(users_map[m.user_id], "upi_id", None) if m.user_id in users_map else None,
            "country": users_map[m.user_id].country if m.user_id in users_map else "IN",
            "preferred_currency": users_map[m.user_id].preferred_currency if m.user_id in users_map else "INR",
        }
        for m in sorted(memberships, key=lambda x: (0 if x.role == "owner" else 1 if x.role == "admin" else 2, x.joined_at))
    ]

    result = {
        "id": group.id,
        "name": group.name,
        "description": group.description,
        "category": group.category,
        "default_currency": group.default_currency,
        "created_by": group.created_by,
        "is_archived": group.is_archived,
        "viewer_role": viewer_role,
        "member_count": len(memberships),
        "expense_count": len(exp_rows),
        "pending_settlement_count": sum(1 for s in stl_rows if s.status == "pending"),
        "total_spend_by_currency": {
            cur: {
                "amount_minor": amt,
                "amount": from_minor_units(amt, cur),
                "currency": cur,
            }
            for cur, amt in sorted(spend_by_currency.items())
        },
        "user_net_by_currency": user_net_by_currency,
        "members": members_out,
        "created_at": group.created_at,
        "updated_at": group.updated_at,
    }

    if invites is not None:
        result["pending_invitations"] = [
            {
                "id": inv.id,
                "invited_email": inv.invited_email,
                "status": inv.status,
                "max_uses": inv.max_uses,
                "use_count": inv.use_count,
                "expires_at": inv.expires_at,
                "created_at": inv.created_at,
            }
            for inv in invites
        ]
    return result


def _serialize_group(db: Session, group: Group, viewer_id: int, *, include_details: bool = False) -> dict:
    memberships = db.query(GroupMember).filter(GroupMember.group_id == group.id).all()
    member_ids = [m.user_id for m in memberships]
    users_rows = db.query(User).filter(User.id.in_(member_ids)).all() if member_ids else []
    users_map = {u.id: u for u in users_rows}
    exp_rows = (
        db.query(Expense)
        .options(selectinload(Expense.allocations))
        .filter(Expense.group_id == group.id)
        .all()
    )
    stl_rows = db.query(Settlement).filter(Settlement.group_id == group.id).all()
    invites = None
    if include_details:
        invites = (
            db.query(Invitation)
            .filter(Invitation.group_id == group.id, Invitation.status == "pending")
            .order_by(Invitation.created_at.desc())
            .all()
        )
    return _build_group_payload(group, viewer_id, memberships, users_map, exp_rows, stl_rows, invites)


def _serialize_groups_bulk(db: Session, groups: list[Group], viewer_id: int) -> list[dict]:
    """Serialize many groups in 4 constant SQL queries (eliminates N+1 latency)."""
    if not groups:
        return []
    gids = [g.id for g in groups]

    members_by_group: dict[int, list[GroupMember]] = defaultdict(list)
    all_member_ids: set[int] = set()
    for m in db.query(GroupMember).filter(GroupMember.group_id.in_(gids)).all():
        members_by_group[m.group_id].append(m)
        all_member_ids.add(m.user_id)

    users_map = (
        {u.id: u for u in db.query(User).filter(User.id.in_(all_member_ids)).all()}
        if all_member_ids
        else {}
    )

    exps_by_group: dict[int, list[Expense]] = defaultdict(list)
    for e in (
        db.query(Expense)
        .options(selectinload(Expense.allocations))
        .filter(Expense.group_id.in_(gids))
        .all()
    ):
        exps_by_group[e.group_id].append(e)

    stls_by_group: dict[int, list[Settlement]] = defaultdict(list)
    for s in db.query(Settlement).filter(Settlement.group_id.in_(gids)).all():
        stls_by_group[s.group_id].append(s)

    return [
        _build_group_payload(
            g,
            viewer_id,
            members_by_group[g.id],
            users_map,
            exps_by_group[g.id],
            stls_by_group[g.id],
        )
        for g in groups
    ]


@router.get("", dependencies=[Depends(require_scope("read"))])
def list_groups(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    include_archived: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all groups the authenticated user belongs to."""
    query = (
        db.query(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .filter(GroupMember.user_id == user.id)
    )
    if not include_archived:
        query = query.filter(Group.is_archived.is_(False))
    if category:
        query = query.filter(Group.category == category)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(Group.name.ilike(pattern) | Group.description.ilike(pattern))

    groups = query.order_by(Group.updated_at.desc()).all()
    return {"groups": _serialize_groups_bulk(db, groups, user.id), "total": len(groups)}


def _create_email_invitation(
    db: Session,
    *,
    group: Group,
    inviter: User,
    target_email: str,
    target_user: User | None = None,
    expires_in_hours: int = 168,
) -> tuple[Invitation, str]:
    """Create a pending email-locked invitation requiring explicit user approval before joining."""
    raw_token = generate_invite_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=expires_in_hours)
    invite = Invitation(
        group_id=group.id,
        invited_by=inviter.id,
        invited_email=target_email,
        token_hash=hash_invite_token(raw_token),
        status="pending",
        max_uses=1,
        use_count=0,
        expires_at=expires_at,
    )
    db.add(invite)
    db.flush()

    if target_user:
        notify_users(
            db,
            user_ids=[target_user.id],
            group_id=group.id,
            notif_type="invitation",
            title=f"Invitation to join {group.name}",
            message=(
                f"{inviter.full_name} invited you to join '{group.name}'. "
                "Open Groups or this invitation to Accept or Decline."
            ),
            link=f"/join/{raw_token}",
            preference_flag="notify_invitations",
        )
    return invite, raw_token


def _accept_invite_record(db: Session, invite: Invitation, user: User) -> dict:
    """Validate and accept an Invitation row, adding the user to the group only after approval."""
    if invite.status != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invitation is {invite.status}.")
    if _ensure_utc(invite.expires_at) <= datetime.now(timezone.utc):
        invite.status = "expired"
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation link has expired.")
    if invite.use_count >= invite.max_uses:
        invite.status = "accepted"
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation link reached max uses.")
    if invite.invited_email and invite.invited_email != user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This invitation was addressed to a different email address.",
        )

    group = db.query(Group).filter(Group.id == invite.group_id).first()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Associated group no longer exists.")

    existing = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group.id, GroupMember.user_id == user.id)
        .first()
    )
    if existing:
        if invite.invited_email == user.email.lower():
            invite.status = "accepted"
            db.commit()
        return {"message": "You are already a member of this group.", "group_id": group.id, "group_name": group.name}

    db.add(GroupMember(group_id=group.id, user_id=user.id, role="member"))
    invite.use_count += 1
    invite.accepted_at = datetime.now(timezone.utc)
    if invite.use_count >= invite.max_uses:
        invite.status = "accepted"

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="member_joined",
        summary=f"{user.full_name} accepted the invitation and joined '{group.name}'.",
        entity_type="member",
        entity_id=user.id,
    )
    notify_group_members(
        db,
        group_id=group.id,
        exclude_user_id=user.id,
        notif_type="group_activity",
        title=f"New member in {group.name}",
        message=f"{user.full_name} accepted your invitation and joined '{group.name}'.",
        link=f"/groups/{group.id}",
        preference_flag="notify_invitations",
    )
    db.commit()
    return {"message": f"Joined '{group.name}' successfully.", "group_id": group.id, "group_name": group.name}


@router.get("/invitations/mine", dependencies=[Depends(require_scope("read"))])
def list_my_invitations(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List pending, non-expired group invitations addressed to the authenticated user."""
    now = datetime.now(timezone.utc)
    invites = (
        db.query(Invitation)
        .filter(Invitation.invited_email == user.email.lower(), Invitation.status == "pending")
        .order_by(Invitation.created_at.desc())
        .all()
    )
    active = [inv for inv in invites if _ensure_utc(inv.expires_at) > now]
    group_ids = {inv.group_id for inv in active}
    inviter_ids = {inv.invited_by for inv in active}
    groups_map = (
        {g.id: g for g in db.query(Group).filter(Group.id.in_(group_ids)).all()} if group_ids else {}
    )
    inviters_map = (
        {u.id: u.full_name for u in db.query(User).filter(User.id.in_(inviter_ids)).all()} if inviter_ids else {}
    )
    return {
        "invitations": [
            {
                "id": inv.id,
                "group_id": inv.group_id,
                "group_name": groups_map[inv.group_id].name if inv.group_id in groups_map else f"Group {inv.group_id}",
                "group_category": groups_map[inv.group_id].category if inv.group_id in groups_map else "Other",
                "default_currency": groups_map[inv.group_id].default_currency if inv.group_id in groups_map else "INR",
                "invited_by_name": inviters_map.get(inv.invited_by, "A SLATE user"),
                "invited_email": inv.invited_email,
                "expires_at": inv.expires_at,
                "created_at": inv.created_at,
            }
            for inv in active
            if inv.group_id in groups_map
        ],
        "total": sum(1 for inv in active if inv.group_id in groups_map),
    }


@router.get("/invitations/token/{token}", dependencies=[Depends(require_scope("read"))])
def preview_invitation_by_token(
    token: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Preview a group invitation token before the user explicitly accepts or declines it."""
    token_hash = hash_invite_token(token.strip())
    invite = db.query(Invitation).filter(Invitation.token_hash == token_hash).first()
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation link is invalid.")
    if invite.status != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invitation is {invite.status}.")
    if _ensure_utc(invite.expires_at) <= datetime.now(timezone.utc):
        invite.status = "expired"
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation link has expired.")
    if invite.use_count >= invite.max_uses:
        invite.status = "accepted"
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation link reached max uses.")
    if invite.invited_email and invite.invited_email != user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This invitation was addressed to a different email address.",
        )

    group = db.query(Group).filter(Group.id == invite.group_id).first()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Associated group no longer exists.")
    inviter = db.query(User).filter(User.id == invite.invited_by).first()
    already_member = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group.id, GroupMember.user_id == user.id)
        .first()
        is not None
    )
    return {
        "id": invite.id,
        "group_id": group.id,
        "group_name": group.name,
        "group_category": group.category,
        "default_currency": group.default_currency,
        "invited_by_name": inviter.full_name if inviter else "A SLATE user",
        "invited_email": invite.invited_email,
        "expires_at": invite.expires_at,
        "already_member": already_member,
    }


@router.post("/invitations/by-id/{invitation_id}/accept", dependencies=[Depends(require_scope("write"))])
def accept_invitation_by_id(
    invitation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Explicitly accept a pending email invitation addressed to the authenticated user."""
    invite = db.query(Invitation).filter(Invitation.id == invitation_id).first()
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")
    if not invite.invited_email or invite.invited_email != user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only accept invitations addressed to your own email.",
        )
    return _accept_invite_record(db, invite, user)


@router.post("/invitations/by-id/{invitation_id}/decline", dependencies=[Depends(require_scope("write"))])
def decline_invitation_by_id(
    invitation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Explicitly decline a pending email invitation addressed to the authenticated user."""
    invite = db.query(Invitation).filter(Invitation.id == invitation_id).first()
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")
    if not invite.invited_email or invite.invited_email != user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only decline invitations addressed to your own email.",
        )
    if invite.status != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invitation is already {invite.status}.")

    invite.status = "revoked"
    group = db.query(Group).filter(Group.id == invite.group_id).first()
    group_name = group.name if group else f"Group {invite.group_id}"
    log_activity(
        db,
        group_id=invite.group_id,
        actor_id=user.id,
        event_type="invitation_declined",
        summary=f"{user.full_name} declined the invitation to '{group_name}'.",
        entity_type="invitation",
        entity_id=invite.id,
    )
    notify_users(
        db,
        user_ids=[invite.invited_by],
        exclude_user_id=user.id,
        group_id=invite.group_id,
        notif_type="invitation",
        title=f"Invitation declined ({group_name})",
        message=f"{user.full_name} declined your invitation to join '{group_name}'.",
        link=f"/groups/{invite.group_id}",
        preference_flag="notify_invitations",
    )
    db.commit()
    return {"message": f"Declined invitation to '{group_name}'.", "group_id": invite.group_id}


@router.post("/invitations/{token}/decline", dependencies=[Depends(require_scope("write"))])
def decline_invitation_by_token(
    token: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Decline a group invitation using its link token."""
    token_hash = hash_invite_token(token.strip())
    invite = db.query(Invitation).filter(Invitation.token_hash == token_hash).first()
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation link is invalid.")
    if invite.invited_email and invite.invited_email != user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This invitation was addressed to a different email address.",
        )
    if invite.status == "pending" and invite.invited_email == user.email.lower():
        invite.status = "revoked"
        group = db.query(Group).filter(Group.id == invite.group_id).first()
        group_name = group.name if group else f"Group {invite.group_id}"
        log_activity(
            db,
            group_id=invite.group_id,
            actor_id=user.id,
            event_type="invitation_declined",
            summary=f"{user.full_name} declined the invitation to '{group_name}'.",
            entity_type="invitation",
            entity_id=invite.id,
        )
        notify_users(
            db,
            user_ids=[invite.invited_by],
            exclude_user_id=user.id,
            group_id=invite.group_id,
            notif_type="invitation",
            title=f"Invitation declined ({group_name})",
            message=f"{user.full_name} declined your invitation to join '{group_name}'.",
            link=f"/groups/{invite.group_id}",
            preference_flag="notify_invitations",
        )
        db.commit()
    return {"message": "Invitation declined."}


def _find_user_by_identifier(
    db: Session,
    raw: str,
    *,
    include_placeholder: bool = False,
) -> tuple[User | None, str]:
    """Resolve a user by email or @username. Returns (user_or_none, normalized_identifier)."""
    cleaned = (raw or "").strip()
    if not cleaned:
        return None, ""
    if looks_like_email(cleaned):
        norm = cleaned.lower()
        q = db.query(User).filter(User.email == norm)
        if not include_placeholder:
            q = q.filter(User.is_active.is_(True))
        return q.first(), norm
    uname = cleaned.lstrip("@").lower()
    return db.query(User).filter(User.username == uname, User.is_active.is_(True)).first(), f"@{uname}"


def _build_member_impact(db: Session, group_id: int, member_user_id: int) -> dict:
    """Compute expenses, settlements, and unsettled balances for a member inside a group."""
    exp_rows = (
        db.query(Expense)
        .options(selectinload(Expense.allocations))
        .filter(Expense.group_id == group_id)
        .all()
    )
    stl_rows = db.query(Settlement).filter(Settlement.group_id == group_id).all()
    all_mids = [m.user_id for m in db.query(GroupMember).filter(GroupMember.group_id == group_id).all()]

    paid_expense_count = sum(1 for e in exp_rows if e.paid_by_id == member_user_id)
    split_expense_count = sum(
        1 for e in exp_rows if any(a.user_id == member_user_id for a in e.allocations)
    )
    involved_expense_ids = {
        e.id
        for e in exp_rows
        if e.paid_by_id == member_user_id or any(a.user_id == member_user_id for a in e.allocations)
    }
    settlement_count = sum(
        1
        for s in stl_rows
        if s.from_user_id == member_user_id or s.to_user_id == member_user_id
    )

    balances = compute_currency_balances(
        all_mids,
        [
            LedgerExpense(
                e.id,
                e.currency,
                e.amount_minor,
                e.paid_by_id,
                [(a.user_id, a.share_minor) for a in e.allocations],
            )
            for e in exp_rows
        ],
        [
            LedgerSettlement(s.id, s.currency, s.from_user_id, s.to_user_id, s.amount_minor, s.status)
            for s in stl_rows
        ],
    )
    unsettled_currencies: list[dict] = []
    for cur, rows in sorted(balances.items()):
        mine = next((r for r in rows if r.user_id == member_user_id), None)
        if mine and mine.net_balance_minor != 0:
            unsettled_currencies.append(
                {
                    "currency": cur,
                    "net_balance_minor": mine.net_balance_minor,
                    "net_balance": from_minor_units(mine.net_balance_minor, cur),
                }
            )

    return {
        "member_user_id": member_user_id,
        "expense_count": len(involved_expense_ids),
        "paid_expense_count": paid_expense_count,
        "split_expense_count": split_expense_count,
        "settlement_count": settlement_count,
        "unsettled_currencies": unsettled_currencies,
        "has_unsettled_balance": len(unsettled_currencies) > 0,
        "can_remove_directly": len(unsettled_currencies) == 0,
    }


@router.post("", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_scope("write"))])
def create_group(
    payload: GroupCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new group.

    - Active registered users receive a pending invitation (must accept to join).
    - Unregistered email addresses are immediately added as visible placeholder members
      so bills can be split right away, AND receive a pending invite link to claim later.
    """
    try:
        currency = normalize_currency(payload.default_currency)
    except MoneyValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    category = payload.category if payload.category in GROUP_CATEGORIES else "Other"
    settings = get_settings()

    group = Group(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        category=category,
        default_currency=currency,
        created_by=user.id,
    )
    db.add(group)
    db.flush()

    db.add(GroupMember(group_id=group.id, user_id=user.id, role="owner"))

    invited_emails: list[str] = []
    added_unregistered_emails: list[str] = []
    unregistered_emails: list[str] = []
    invite_links: list[dict] = []
    seen_user_ids: set[int] = {user.id}
    seen_raw: set[str] = set()

    raw_invites = [str(e) for e in payload.member_emails] + [str(i) for i in payload.member_identifiers]
    for raw in raw_invites:
        member_user, norm = _find_user_by_identifier(db, raw, include_placeholder=True)
        if not norm or norm in seen_raw:
            continue
        seen_raw.add(norm)

        if member_user and not getattr(member_user, "is_placeholder", False):
            # Existing active registered user: keep consent-based pending invitation
            if member_user.id in seen_user_ids:
                continue
            seen_user_ids.add(member_user.id)
            _inv, raw_token = _create_email_invitation(
                db,
                group=group,
                inviter=user,
                target_email=member_user.email.lower(),
                target_user=member_user,
            )
            invited_emails.append(member_user.email.lower())
            invite_links.append(
                {
                    "email": member_user.email.lower(),
                    "name": member_user.full_name,
                    "status": "invited",
                    "invite_url": f"{settings.frontend_url.rstrip('/')}/join/{raw_token}",
                }
            )
        elif looks_like_email(norm):
            # Unregistered email: add immediately as a visible placeholder member + create claim invite
            placeholder = member_user
            if not placeholder:
                placeholder = create_placeholder_user(
                    db,
                    email=norm,
                    country=user.country,
                    preferred_currency=currency,
                )
            if placeholder.id in seen_user_ids:
                continue
            seen_user_ids.add(placeholder.id)
            db.add(GroupMember(group_id=group.id, user_id=placeholder.id, role="member"))
            _inv, raw_token = _create_email_invitation(
                db,
                group=group,
                inviter=user,
                target_email=norm,
                target_user=None,
            )
            added_unregistered_emails.append(norm)
            invite_links.append(
                {
                    "email": norm,
                    "name": placeholder.full_name,
                    "status": "added_unregistered",
                    "invite_url": f"{settings.frontend_url.rstrip('/')}/join/{raw_token}",
                }
            )
        else:
            unregistered_emails.append(norm)

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="group_created",
        summary=f"{user.full_name} created group '{group.name}' ({group.default_currency}).",
        entity_type="group",
        entity_id=group.id,
    )
    if invited_emails:
        log_activity(
            db,
            group_id=group.id,
            actor_id=user.id,
            event_type="invitation_created",
            summary=f"{user.full_name} sent pending invitation(s) to {', '.join(invited_emails)}.",
            entity_type="invitation",
        )
    if added_unregistered_emails:
        log_activity(
            db,
            group_id=group.id,
            actor_id=user.id,
            event_type="member_added_unregistered",
            summary=(
                f"{user.full_name} added unregistered email(s) to split bills immediately: "
                f"{', '.join(added_unregistered_emails)}."
            ),
            entity_type="member",
        )

    db.commit()
    db.refresh(group)

    # Dispatch invite emails after commit so we never hold DB locks or send dead links on rollback
    emails_sent_count = 0
    for lnk in invite_links:
        em_res = send_group_invitation_email(
            to_email=lnk["email"],
            group_name=group.name,
            inviter_name=user.full_name,
            invite_url=lnk["invite_url"],
            is_unregistered=(lnk["status"] == "added_unregistered"),
        )
        lnk["email_sent"] = em_res["sent"]
        lnk["email_status"] = em_res["status"]
        if em_res["sent"]:
            emails_sent_count += 1

    response = _serialize_group(db, group, user.id, include_details=True)
    if invited_emails:
        response["invited_emails"] = invited_emails
    if added_unregistered_emails:
        response["added_unregistered_emails"] = added_unregistered_emails
    if unregistered_emails:
        response["unregistered_emails"] = unregistered_emails
    if invite_links:
        response["invite_links"] = invite_links
        response["emails_sent_count"] = emails_sent_count
    return response


@router.get("/{group_id}", dependencies=[Depends(require_scope("read"))])
def get_group(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch full details for a group (members only)."""
    group, _membership = require_group_membership(db, group_id, user.id)
    return _serialize_group(db, group, user.id, include_details=True)


@router.put("/{group_id}", dependencies=[Depends(require_scope("write"))])
def update_group(
    group_id: int,
    payload: GroupUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update group settings (owner or admin only)."""
    group, _membership = require_group_admin(db, group_id, user.id)

    if payload.name is not None:
        group.name = payload.name.strip()
    if payload.description is not None:
        group.description = payload.description.strip() or None
    if payload.category is not None:
        if payload.category not in GROUP_CATEGORIES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid category. Choose from: {', '.join(GROUP_CATEGORIES)}.",
            )
        group.category = payload.category
    if payload.default_currency is not None:
        try:
            group.default_currency = normalize_currency(payload.default_currency)
        except MoneyValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.is_archived is not None:
        group.is_archived = payload.is_archived

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="group_updated",
        summary=f"{user.full_name} updated settings for '{group.name}'.",
        entity_type="group",
        entity_id=group.id,
    )
    db.commit()
    db.refresh(group)
    return _serialize_group(db, group, user.id, include_details=True)


@router.delete("/{group_id}", dependencies=[Depends(require_scope("write"))])
def delete_group(
    group_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a group and its records (owner only)."""
    group, _membership = require_group_owner(db, group_id, user.id)
    name = group.name
    db.delete(group)
    db.commit()
    return {"message": f"Group '{name}' has been deleted.", "deleted_group_id": group_id}


@router.post("/{group_id}/members", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_scope("write"))])
def add_member(
    group_id: int,
    payload: AddMemberRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add or invite a member to the group.

    - Active registered user (by email or @username): sends a pending invitation requiring approval.
    - Unregistered email: adds them immediately as a visible placeholder member so bills can be split right away,
      AND creates a pending invite link to share / auto-link when they register.
    - Name-only guest (full_name without email/username): adds them immediately as a guest member.
    """
    group, _membership = require_group_admin(db, group_id, user.id)
    settings = get_settings()
    raw_identifier = (payload.identifier or payload.username or (str(payload.email) if payload.email else "")).strip()
    raw_name = (payload.full_name or "").strip()

    # Case 1: Name-only guest (e.g. inline creation of "Ajay" from AI Magic Fill)
    if not raw_identifier:
        if not raw_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide an email address, @username, or guest name.",
            )
        guest = create_placeholder_user(
            db,
            full_name=raw_name,
            country=user.country,
            preferred_currency=group.default_currency,
        )
        db.add(GroupMember(group_id=group.id, user_id=guest.id, role="member"))
        log_activity(
            db,
            group_id=group.id,
            actor_id=user.id,
            event_type="member_added_guest",
            summary=f"{user.full_name} added guest member '{guest.full_name}' to '{group.name}'.",
            entity_type="member",
            entity_id=guest.id,
        )
        db.commit()
        result = _serialize_group(db, group, user.id, include_details=True)
        result["message"] = f"Added '{guest.full_name}' as a guest member. You can split bills right away."
        result["member_status"] = "added_guest"
        result["member"] = next((m for m in result["members"] if m["user_id"] == guest.id), None)
        return result

    target_user, norm_label = _find_user_by_identifier(db, raw_identifier, include_placeholder=True)

    # Case 2: Unregistered real email -> add immediately as placeholder member + create claim invite link
    if not target_user and looks_like_email(raw_identifier):
        target_email = raw_identifier.lower()
        placeholder = create_placeholder_user(
            db,
            email=target_email,
            full_name=raw_name or None,
            country=user.country,
            preferred_currency=group.default_currency,
        )
        db.add(GroupMember(group_id=group.id, user_id=placeholder.id, role="member"))
        _inv, raw_token = _create_email_invitation(
            db,
            group=group,
            inviter=user,
            target_email=target_email,
            target_user=None,
        )
        log_activity(
            db,
            group_id=group.id,
            actor_id=user.id,
            event_type="member_added_unregistered",
            summary=(
                f"{user.full_name} added {placeholder.full_name} ({target_email}, unregistered) to '{group.name}'."
            ),
            entity_type="member",
            entity_id=placeholder.id,
        )
        db.commit()
        invite_url = f"{settings.frontend_url.rstrip('/')}/join/{raw_token}"
        em_res = send_group_invitation_email(
            to_email=target_email,
            group_name=group.name,
            inviter_name=user.full_name,
            invite_url=invite_url,
            is_unregistered=True,
        )
        result = _serialize_group(db, group, user.id, include_details=True)
        result["message"] = (
            f"Added {target_email} immediately and sent an invite email!"
            if em_res["sent"]
            else (
                f"Added {target_email} immediately so you can split bills now. "
                "Share the invite link so they can sign up and claim their bills."
            )
        )
        result["member_status"] = "added_unregistered"
        result["invite_url"] = invite_url
        result["email_sent"] = em_res["sent"]
        result["email_status"] = em_res["status"]
        result["member"] = next((m for m in result["members"] if m["user_id"] == placeholder.id), None)
        return result

    # Case 3: Existing placeholder email being added to another group
    if target_user and getattr(target_user, "is_placeholder", False):
        existing = (
            db.query(GroupMember)
            .filter(GroupMember.group_id == group_id, GroupMember.user_id == target_user.id)
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already a member of the group.",
            )
        if raw_name and target_user.full_name != raw_name:
            target_user.full_name = raw_name[:120]
        db.add(GroupMember(group_id=group.id, user_id=target_user.id, role="member"))
        _inv, raw_token = _create_email_invitation(
            db,
            group=group,
            inviter=user,
            target_email=target_user.email.lower(),
            target_user=None,
        )
        log_activity(
            db,
            group_id=group.id,
            actor_id=user.id,
            event_type="member_added_unregistered",
            summary=(
                f"{user.full_name} added {target_user.full_name} ({target_user.email}, unregistered) to '{group.name}'."
            ),
            entity_type="member",
            entity_id=target_user.id,
        )
        db.commit()
        invite_url = f"{settings.frontend_url.rstrip('/')}/join/{raw_token}"
        em_res = send_group_invitation_email(
            to_email=target_user.email.lower(),
            group_name=group.name,
            inviter_name=user.full_name,
            invite_url=invite_url,
            is_unregistered=True,
        )
        result = _serialize_group(db, group, user.id, include_details=True)
        result["message"] = (
            f"Added {target_user.email} immediately and sent an invite email!"
            if em_res["sent"]
            else f"Added {target_user.email} immediately. You can split bills with them now."
        )
        result["member_status"] = "added_unregistered"
        result["invite_url"] = invite_url
        result["email_sent"] = em_res["sent"]
        result["email_status"] = em_res["status"]
        result["member"] = next((m for m in result["members"] if m["user_id"] == target_user.id), None)
        return result

    # Case 4: Unknown @username (not an email)
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No active SLATE account found for '{norm_label}'. Enter an email address to add them immediately, or share an invite link.",
        )

    # Case 5: Existing active registered user -> consent-based pending invitation
    target_email = target_user.email.lower()
    existing = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == target_user.id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user is already a member of the group.",
        )

    existing_invite = (
        db.query(Invitation)
        .filter(
            Invitation.group_id == group_id,
            Invitation.invited_email == target_email,
            Invitation.status == "pending",
        )
        .first()
    )
    if existing_invite and _ensure_utc(existing_invite.expires_at) > datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending invitation has already been sent to this user.",
        )

    _inv, raw_token = _create_email_invitation(
        db,
        group=group,
        inviter=user,
        target_email=target_email,
        target_user=target_user,
    )
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="invitation_created",
        summary=f"{user.full_name} invited {target_user.full_name} ({target_email}) to '{group.name}'.",
        entity_type="invitation",
        entity_id=target_user.id,
    )
    db.commit()
    invite_url = f"{settings.frontend_url.rstrip('/')}/join/{raw_token}"
    em_res = send_group_invitation_email(
        to_email=target_email,
        group_name=group.name,
        inviter_name=user.full_name,
        invite_url=invite_url,
        is_unregistered=False,
    )
    result = _serialize_group(db, group, user.id, include_details=True)
    result["message"] = (
        f"Invitation email sent to {target_user.full_name} ({target_email}). They will join after accepting."
        if em_res["sent"]
        else f"Invitation sent to {target_user.full_name}. They will join after accepting."
    )
    result["member_status"] = "invited"
    result["invite_url"] = invite_url
    result["email_sent"] = em_res["sent"]
    result["email_status"] = em_res["status"]
    return result


@router.patch("/{group_id}/members/{member_user_id}", dependencies=[Depends(require_scope("write"))])
def update_member(
    group_id: int,
    member_user_id: int,
    payload: UpdateMemberRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Edit display name or attach/update email for an unregistered/guest member."""
    group, _actor = require_group_admin(db, group_id, user.id)
    target_membership = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == member_user_id)
        .first()
    )
    if not target_membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in group.")

    target_user = db.query(User).filter(User.id == member_user_id).first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member user not found.")
    if not getattr(target_user, "is_placeholder", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registered users manage their own name and email in Settings.",
        )

    if payload.full_name is not None:
        cleaned = payload.full_name.strip()[:120]
        if len(cleaned) < 1:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Name cannot be empty.")
        target_user.full_name = cleaned

    new_invite_token: str | None = None
    new_invite_email: str | None = None
    if payload.email is not None:
        old_email = (target_user.email or "").strip().lower()
        new_email = str(payload.email).strip().lower()
        conflict = db.query(User).filter(User.email == new_email, User.id != target_user.id).first()
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"An account or member with email '{new_email}' already exists.",
            )
        target_user.email = new_email
        if old_email != new_email and not is_guest_email(old_email):
            stale_invs = (
                db.query(Invitation)
                .filter(
                    Invitation.group_id == group_id,
                    Invitation.invited_email == old_email,
                    Invitation.status == "pending",
                )
                .all()
            )
            for inv in stale_invs:
                inv.status = "revoked"
        existing_inv = (
            db.query(Invitation)
            .filter(
                Invitation.group_id == group_id,
                Invitation.invited_email == new_email,
                Invitation.status == "pending",
            )
            .first()
        )
        if not existing_inv:
            _inv, new_invite_token = _create_email_invitation(
                db,
                group=group,
                inviter=user,
                target_email=new_email,
                target_user=None,
            )
            new_invite_email = new_email

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="member_updated",
        summary=f"{user.full_name} updated guest member details for '{target_user.full_name}'.",
        entity_type="member",
        entity_id=target_user.id,
    )
    db.commit()
    result = _serialize_group(db, group, user.id, include_details=True)
    if new_invite_token and new_invite_email:
        settings = get_settings()
        invite_url = f"{settings.frontend_url.rstrip('/')}/join/{new_invite_token}"
        em_res = send_group_invitation_email(
            to_email=new_invite_email,
            group_name=group.name,
            inviter_name=user.full_name,
            invite_url=invite_url,
            is_unregistered=True,
        )
        result["invite_url"] = invite_url
        result["email_sent"] = em_res["sent"]
        result["email_status"] = em_res["status"]
    return result


@router.get("/{group_id}/members/{member_user_id}/impact", dependencies=[Depends(require_scope("read"))])
def get_member_impact(
    group_id: int,
    member_user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Inspect a member's expenses, settlements, and unsettled balances before removing them."""
    require_group_membership(db, group_id, user.id)
    target_membership = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == member_user_id)
        .first()
    )
    if not target_membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in group.")
    impact = _build_member_impact(db, group_id, member_user_id)
    target_user = db.query(User).filter(User.id == member_user_id).first()
    impact["full_name"] = target_user.full_name if target_user else f"User {member_user_id}"
    impact["email"] = target_user.email if target_user else ""
    impact["role"] = target_membership.role
    return impact


@router.post("/{group_id}/members/{member_user_id}/reassign-and-remove", dependencies=[Depends(require_scope("write"))])
def reassign_and_remove_member(
    group_id: int,
    member_user_id: int,
    payload: ReassignMemberRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Transfer all of a member's expenses, split shares, and settlements to another member, then optionally remove them."""
    group, _actor = require_group_admin(db, group_id, user.id)
    target_user_id = payload.target_user_id

    if target_user_id == member_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose a different member to reassign bills to.",
        )

    source_membership = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == member_user_id)
        .first()
    )
    if not source_membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member to reassign was not found in group.")
    if source_membership.role == "owner" and payload.remove_after:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The group owner cannot be removed. Delete the group instead.",
        )

    dest_membership = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == target_user_id)
        .first()
    )
    if not dest_membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target member must already belong to this group.",
        )

    source_user = db.query(User).filter(User.id == member_user_id).first()
    dest_user = db.query(User).filter(User.id == target_user_id).first()
    source_name = source_user.full_name if source_user else f"User {member_user_id}"
    dest_name = dest_user.full_name if dest_user else f"User {target_user_id}"

    # 1. Guard against completed settlements directly between source and destination
    stl_rows = db.query(Settlement).filter(Settlement.group_id == group_id).all()
    for s in stl_rows:
        is_pair = {s.from_user_id, s.to_user_id} == {member_user_id, target_user_id}
        if is_pair and s.status == "completed":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot reassign directly to {dest_name} because a completed settlement already exists "
                    f"between {source_name} and {dest_name}. Choose another member or settle the remaining balance first."
                ),
            )

    # 2. Reassign settlements (cancel pending self-pair settlements)
    reassigned_settlements = 0
    for s in stl_rows:
        is_pair = {s.from_user_id, s.to_user_id} == {member_user_id, target_user_id}
        if is_pair:
            if s.status == "pending":
                s.status = "cancelled"
                s.cancelled_at = datetime.now(timezone.utc)
            continue
        changed = False
        if s.from_user_id == member_user_id:
            s.from_user_id = target_user_id
            changed = True
        if s.to_user_id == member_user_id:
            s.to_user_id = target_user_id
            changed = True
        if changed:
            reassigned_settlements += 1

    # 3. Reassign expenses (payer, allocations merged cleanly, participants deduplicated)
    exp_rows = (
        db.query(Expense)
        .options(selectinload(Expense.allocations), selectinload(Expense.participants))
        .filter(Expense.group_id == group_id)
        .all()
    )
    reassigned_expenses = 0
    for e in exp_rows:
        touched = False
        if e.paid_by_id == member_user_id:
            e.paid_by_id = target_user_id
            touched = True

        src_alloc = next((a for a in e.allocations if a.user_id == member_user_id), None)
        if src_alloc:
            dst_alloc = next((a for a in e.allocations if a.user_id == target_user_id), None)
            if dst_alloc:
                dst_alloc.share_minor += src_alloc.share_minor
                if src_alloc.label and dst_alloc.label:
                    dst_alloc.label = f"{dst_alloc.label} + {src_alloc.label}"[:120]
                elif src_alloc.label:
                    dst_alloc.label = src_alloc.label[:120]
                if e.split_method in ("exact", "custom"):
                    dst_alloc.input_value = from_minor_units(dst_alloc.share_minor, e.currency)
                elif e.split_method == "equal":
                    # Preserve merged share amounts so subsequent edits don't silently re-split evenly
                    e.split_method = "exact"
                    for a in e.allocations:
                        if a.id != src_alloc.id:
                            a.input_value = from_minor_units(a.share_minor, e.currency)
                elif e.split_method in ("percentage", "shares") and src_alloc.input_value is not None and dst_alloc.input_value is not None:
                    from decimal import Decimal, InvalidOperation
                    try:
                        combined = Decimal(str(dst_alloc.input_value)) + Decimal(str(src_alloc.input_value))
                        dst_alloc.input_value = format(combined.normalize(), "f")
                    except (InvalidOperation, ValueError):
                        pass
                db.delete(src_alloc)
            else:
                src_alloc.user_id = target_user_id
            touched = True

        src_part = next((p for p in e.participants if p.user_id == member_user_id), None)
        if src_part:
            dst_part = next((p for p in e.participants if p.user_id == target_user_id), None)
            if dst_part:
                db.delete(src_part)
            else:
                src_part.user_id = target_user_id
            touched = True

        if touched:
            reassigned_expenses += 1

    db.flush()

    if payload.remove_after:
        db.delete(source_membership)
        if source_user and not is_guest_email(source_user.email):
            pending_invs = (
                db.query(Invitation)
                .filter(
                    Invitation.group_id == group_id,
                    Invitation.invited_email == source_user.email.lower(),
                    Invitation.status == "pending",
                )
                .all()
            )
            for inv in pending_invs:
                inv.status = "revoked"

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="member_reassigned_and_removed" if payload.remove_after else "member_reassigned",
        summary=(
            f"{user.full_name} reassigned {reassigned_expenses} expense(s)"
            + (f" and {reassigned_settlements} settlement(s)" if reassigned_settlements else "")
            + f" from {source_name} to {dest_name}"
            + (f" and removed {source_name} from '{group.name}'." if payload.remove_after else ".")
        ),
        entity_type="member",
        entity_id=member_user_id,
    )
    db.commit()

    result = _serialize_group(db, group, user.id, include_details=True)
    result["message"] = (
        f"Reassigned {reassigned_expenses} expense(s) from {source_name} to {dest_name}"
        + (f" and removed {source_name}." if payload.remove_after else ".")
    )
    result["reassigned_expenses"] = reassigned_expenses
    result["reassigned_settlements"] = reassigned_settlements
    return result


@router.delete("/{group_id}/members/{member_user_id}", dependencies=[Depends(require_scope("write"))])
def remove_member(
    group_id: int,
    member_user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a member (owner/admin removes others; members may leave if settled)."""
    group, actor_membership = require_group_membership(db, group_id, user.id)
    target_membership = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == member_user_id)
        .first()
    )
    if not target_membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in group.")

    if target_membership.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The group owner cannot be removed. Delete the group instead.",
        )

    is_self = member_user_id == user.id
    if not is_self and actor_membership.role not in ("owner", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only group owners or admins can remove other members.",
        )

    impact = _build_member_impact(db, group_id, member_user_id)
    if impact["has_unsettled_balance"]:
        unsettled = [row["currency"] for row in impact["unsettled_currencies"]]
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot remove member with unsettled balance(s) in: {', '.join(unsettled)}. "
                "Either reassign their bills to another member or settle/clear the balance first."
            ),
        )

    target_user = db.query(User).filter(User.id == member_user_id).first()
    target_name = target_user.full_name if target_user else f"User {member_user_id}"
    db.delete(target_membership)
    if target_user and not is_guest_email(target_user.email):
        pending_invs = (
            db.query(Invitation)
            .filter(
                Invitation.group_id == group_id,
                Invitation.invited_email == target_user.email.lower(),
                Invitation.status == "pending",
            )
            .all()
        )
        for inv in pending_invs:
            inv.status = "revoked"
    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="member_removed",
        summary=f"{target_name} {'left' if is_self else 'was removed from'} '{group.name}'.",
        entity_type="member",
        entity_id=member_user_id,
    )
    db.commit()
    return {"message": f"{target_name} removed from group."}


@router.post("/{group_id}/invitations", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_scope("write"))])
def create_invitation(
    group_id: int,
    payload: CreateInvitationRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a secure shareable group invitation link."""
    group, _membership = require_group_admin(db, group_id, user.id)
    settings = get_settings()

    raw_token = generate_invite_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=payload.expires_in_hours)
    invite = Invitation(
        group_id=group.id,
        invited_by=user.id,
        invited_email=payload.invited_email.strip().lower() if payload.invited_email else None,
        token_hash=hash_invite_token(raw_token),
        status="pending",
        max_uses=payload.max_uses,
        use_count=0,
        expires_at=expires_at,
    )
    db.add(invite)

    if invite.invited_email:
        target = db.query(User).filter(User.email == invite.invited_email).first()
        if target:
            notify_users(
                db,
                user_ids=[target.id],
                group_id=group.id,
                notif_type="invitation",
                title=f"Invitation to join {group.name}",
                message=f"{user.full_name} invited you to join '{group.name}'.",
                link=f"/join/{raw_token}",
                preference_flag="notify_invitations",
            )

    log_activity(
        db,
        group_id=group.id,
        actor_id=user.id,
        event_type="invitation_created",
        summary=f"{user.full_name} created an invitation link for '{group.name}'.",
        entity_type="invitation",
    )
    db.commit()
    db.refresh(invite)

    invite_url = f"{settings.frontend_url.rstrip('/')}/join/{raw_token}"
    email_res = {"sent": False, "status": "not_applicable"}
    if invite.invited_email:
        target = db.query(User).filter(User.email == invite.invited_email).first()
        is_unreg = (target is None) or bool(getattr(target, "is_placeholder", False))
        email_res = send_group_invitation_email(
            to_email=invite.invited_email,
            group_name=group.name,
            inviter_name=user.full_name,
            invite_url=invite_url,
            is_unregistered=is_unreg,
        )

    return {
        "id": invite.id,
        "group_id": group.id,
        "token": raw_token,
        "invite_url": invite_url,
        "invited_email": invite.invited_email,
        "max_uses": invite.max_uses,
        "expires_at": invite.expires_at,
        "status": invite.status,
        "email_sent": email_res["sent"],
        "email_status": email_res["status"],
    }


@router.delete("/{group_id}/invitations/{invitation_id}", dependencies=[Depends(require_scope("write"))])
def revoke_invitation(
    group_id: int,
    invitation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke a pending group invitation."""
    require_group_admin(db, group_id, user.id)
    invite = (
        db.query(Invitation)
        .filter(Invitation.id == invitation_id, Invitation.group_id == group_id)
        .first()
    )
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")
    invite.status = "revoked"
    db.commit()
    return {"message": "Invitation revoked."}


@router.post("/invitations/{token}/accept", dependencies=[Depends(require_scope("write"))])
def accept_invitation(
    token: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Accept a group invitation token and join the group."""
    token_hash = hash_invite_token(token.strip())
    invite = db.query(Invitation).filter(Invitation.token_hash == token_hash).first()
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation link is invalid.")
    return _accept_invite_record(db, invite, user)


@router.get("/{group_id}/activity", dependencies=[Depends(require_scope("read"))])
def get_group_activity(
    group_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve chronological activity log for a group."""
    require_group_membership(db, group_id, user.id)
    logs = (
        db.query(ActivityLog)
        .filter(ActivityLog.group_id == group_id)
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
        .all()
    )
    actor_ids = {l.actor_id for l in logs if l.actor_id}
    actors = {u.id: u.full_name for u in db.query(User).filter(User.id.in_(actor_ids)).all()} if actor_ids else {}
    return {
        "activity": [
            {
                "id": l.id,
                "event_type": l.event_type,
                "summary": l.summary,
                "actor_name": actors.get(l.actor_id, "System") if l.actor_id else "System",
                "entity_type": l.entity_type,
                "entity_id": l.entity_id,
                "created_at": l.created_at,
            }
            for l in logs
        ]
    }
