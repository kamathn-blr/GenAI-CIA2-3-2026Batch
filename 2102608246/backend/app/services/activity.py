"""Helpers for recording group activity logs and in-app notifications."""
from __future__ import annotations

import json
from typing import Iterable, Optional

from sqlalchemy.orm import Session

from app.models.entities import ActivityLog, GroupMember, Notification, User, UserPreference


def log_activity(
    db: Session,
    *,
    group_id: Optional[int],
    actor_id: Optional[int],
    event_type: str,
    summary: str,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    metadata: Optional[dict] = None,
) -> ActivityLog:
    entry = ActivityLog(
        group_id=group_id,
        actor_id=actor_id,
        event_type=event_type,
        summary=summary[:300],
        entity_type=entity_type,
        entity_id=entity_id,
        metadata_json=json.dumps(metadata) if metadata else None,
    )
    db.add(entry)
    return entry


def notify_users(
    db: Session,
    *,
    user_ids: Iterable[int],
    exclude_user_id: Optional[int] = None,
    group_id: Optional[int] = None,
    notif_type: str,
    title: str,
    message: str,
    link: Optional[str] = None,
    preference_flag: Optional[str] = None,
) -> None:
    targets = {uid for uid in user_ids if uid != exclude_user_id}
    if not targets:
        return

    # Skip placeholder/unregistered members so we do not queue notifications for unclaimed accounts.
    placeholder_ids = {
        r[0]
        for r in db.query(User.id).filter(User.id.in_(targets), User.is_placeholder.is_(True)).all()
    }
    targets -= placeholder_ids
    if not targets:
        return

    prefs_map: dict[int, UserPreference] = {}
    if preference_flag:
        rows = db.query(UserPreference).filter(UserPreference.user_id.in_(targets)).all()
        prefs_map = {r.user_id: r for r in rows}

    for uid in targets:
        if preference_flag and uid in prefs_map:
            if not getattr(prefs_map[uid], preference_flag, True):
                continue
        db.add(
            Notification(
                user_id=uid,
                group_id=group_id,
                type=notif_type,
                title=title[:160],
                message=message[:400],
                link=link,
                is_read=False,
            )
        )


def notify_group_members(
    db: Session,
    *,
    group_id: int,
    exclude_user_id: Optional[int],
    notif_type: str,
    title: str,
    message: str,
    link: Optional[str] = None,
    preference_flag: Optional[str] = None,
) -> None:
    member_rows = db.query(GroupMember.user_id).filter(GroupMember.group_id == group_id).all()
    notify_users(
        db,
        user_ids=[row[0] for row in member_rows],
        exclude_user_id=exclude_user_id,
        group_id=group_id,
        notif_type=notif_type,
        title=title,
        message=message,
        link=link,
        preference_flag=preference_flag,
    )
