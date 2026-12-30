"""Add Google OAuth fields (auth_provider, google_sub, email_verified) to users table.

Revision ID: 0002_add_google_oauth_fields
Revises: 0001_initial_schema
Create Date: 2026-12-20
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002_add_google_oauth_fields"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_cols = {col["name"] for col in inspector.get_columns("users")}

    with op.batch_alter_table("users") as batch_op:
        if "auth_provider" not in existing_cols:
            batch_op.add_column(
                sa.Column("auth_provider", sa.String(length=20), nullable=False, server_default="email")
            )
        if "google_sub" not in existing_cols:
            batch_op.add_column(sa.Column("google_sub", sa.String(length=128), nullable=True))
            batch_op.create_index("ix_users_google_sub", ["google_sub"], unique=True)
        if "email_verified" not in existing_cols:
            batch_op.add_column(
                sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.false())
            )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_google_sub")
        batch_op.drop_column("email_verified")
        batch_op.drop_column("google_sub")
        batch_op.drop_column("auth_provider")
