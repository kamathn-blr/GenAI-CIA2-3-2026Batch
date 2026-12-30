"""Add is_placeholder boolean column to users for unregistered/guest group members.

Revision ID: 0006_add_user_placeholder
Revises: 0005_add_budget_and_recurring
Create Date: 2026-12-25
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006_add_user_placeholder"
down_revision: Union[str, None] = "0005_add_budget_and_recurring"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    user_cols = {col["name"] for col in inspector.get_columns("users")}
    if "is_placeholder" not in user_cols:
        with op.batch_alter_table("users") as batch_op:
            batch_op.add_column(
                sa.Column(
                    "is_placeholder",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.false(),
                )
            )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("is_placeholder")
