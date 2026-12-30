"""Add unique username column to users table.

Revision ID: 0003_add_username_to_users
Revises: 0002_add_google_oauth_fields
Create Date: 2026-12-20
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003_add_username_to_users"
down_revision: Union[str, None] = "0002_add_google_oauth_fields"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_cols = {col["name"] for col in inspector.get_columns("users")}

    if "username" not in existing_cols:
        with op.batch_alter_table("users") as batch_op:
            batch_op.add_column(sa.Column("username", sa.String(length=32), nullable=True))
            batch_op.create_index("ix_users_username", ["username"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_username")
        batch_op.drop_column("username")
