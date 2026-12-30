"""Add monthly_budget_minor to user_preferences and recurrence columns to expenses.

Revision ID: 0005_add_budget_and_recurring
Revises: 0004_add_upi_id_to_users
Create Date: 2026-12-21
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005_add_budget_and_recurring"
down_revision: Union[str, None] = "0004_add_upi_id_to_users"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    pref_cols = {col["name"] for col in inspector.get_columns("user_preferences")}
    if "monthly_budget_minor" not in pref_cols:
        with op.batch_alter_table("user_preferences") as batch_op:
            batch_op.add_column(sa.Column("monthly_budget_minor", sa.BigInteger(), nullable=True))

    exp_cols = {col["name"] for col in inspector.get_columns("expenses")}
    with op.batch_alter_table("expenses") as batch_op:
        if "recurrence_frequency" not in exp_cols:
            batch_op.add_column(sa.Column("recurrence_frequency", sa.String(length=16), nullable=True))
        if "next_recurrence_date" not in exp_cols:
            batch_op.add_column(sa.Column("next_recurrence_date", sa.DateTime(timezone=True), nullable=True))
            batch_op.create_index("ix_expenses_next_recurrence_date", ["next_recurrence_date"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("expenses") as batch_op:
        batch_op.drop_index("ix_expenses_next_recurrence_date")
        batch_op.drop_column("next_recurrence_date")
        batch_op.drop_column("recurrence_frequency")

    with op.batch_alter_table("user_preferences") as batch_op:
        batch_op.drop_column("monthly_budget_minor")
