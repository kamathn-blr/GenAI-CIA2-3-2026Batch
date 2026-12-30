-- SLATE Read-Only Reporting Views for Supabase PostgreSQL
-- Paste this into Supabase -> SQL Editor -> New query -> Run.
-- Safe & non-destructive: ONLY creates/refreshes read-only v_* views; never modifies or deletes your app tables.
-- After running, look at the "v_*" items in Supabase -> Table Editor (no password_hash, readable amounts, clear names).

-- Optional: refresh only the view definitions (safe to re-run anytime)
DROP VIEW IF EXISTS v_expense_splits_detailed;
DROP VIEW IF EXISTS v_group_members_detailed;
DROP VIEW IF EXISTS v_settlements_detailed;
DROP VIEW IF EXISTS v_spending_by_category;
DROP VIEW IF EXISTS v_expenses_detailed;
DROP VIEW IF EXISTS v_group_overview;
DROP VIEW IF EXISTS v_user_accounts;

CREATE VIEW v_user_accounts AS
SELECT
    u.id,
    u.full_name,
    u.username,
    u.email,
    u.auth_provider,
    u.email_verified,
    u.country,
    u.preferred_currency,
    p.timezone,
    p.language,
    u.is_active,
    u.created_at
FROM users u
LEFT JOIN user_preferences p ON p.user_id = u.id
ORDER BY u.created_at DESC;

CREATE VIEW v_group_overview AS
SELECT
    g.id AS group_id,
    g.name AS group_name,
    g.category,
    g.default_currency,
    u.full_name AS owner_name,
    u.username AS owner_username,
    u.email AS owner_email,
    COUNT(DISTINCT gm.user_id) AS member_count,
    COUNT(DISTINCT e.id) AS expense_count,
    g.is_archived,
    g.created_at
FROM groups g
JOIN users u ON u.id = g.created_by
LEFT JOIN group_members gm ON gm.group_id = g.id
LEFT JOIN expenses e ON e.group_id = g.id
GROUP BY g.id, u.full_name, u.username, u.email
ORDER BY g.created_at DESC;

CREATE VIEW v_group_members_detailed AS
SELECT
    g.name AS group_name,
    g.category AS group_category,
    u.full_name AS member_name,
    u.username AS member_username,
    u.email AS member_email,
    gm.role,
    gm.joined_at
FROM group_members gm
JOIN groups g ON g.id = gm.group_id
JOIN users u ON u.id = gm.user_id
ORDER BY g.name ASC, gm.role DESC, gm.joined_at ASC;

CREATE VIEW v_expenses_detailed AS
SELECT
    e.id AS expense_id,
    g.name AS group_name,
    g.category AS group_category,
    e.title,
    e.category AS expense_category,
    e.currency,
    ROUND((e.amount_minor::numeric / POWER(10::numeric, e.currency_minor_units)), e.currency_minor_units) AS amount,
    e.split_method,
    payer.full_name AS paid_by_name,
    payer.username AS paid_by_username,
    payer.email AS paid_by_email,
    e.group_currency,
    e.exchange_rate_used,
    e.exchange_rate_source,
    e.expense_date,
    e.notes
FROM expenses e
JOIN groups g ON g.id = e.group_id
JOIN users payer ON payer.id = e.paid_by_id
ORDER BY e.expense_date DESC;

CREATE VIEW v_expense_splits_detailed AS
SELECT
    e.id AS expense_id,
    g.name AS group_name,
    e.title AS expense_title,
    e.category AS expense_category,
    u.full_name AS participant_name,
    u.username AS participant_username,
    e.currency,
    ROUND((ea.share_minor::numeric / POWER(10::numeric, e.currency_minor_units)), e.currency_minor_units) AS share_amount,
    e.split_method,
    ea.input_value,
    payer.full_name AS paid_by_name,
    e.expense_date
FROM expense_allocations ea
JOIN expenses e ON e.id = ea.expense_id
JOIN groups g ON g.id = e.group_id
JOIN users u ON u.id = ea.user_id
JOIN users payer ON payer.id = e.paid_by_id
ORDER BY e.expense_date DESC, e.id DESC, u.full_name ASC;

CREATE VIEW v_spending_by_category AS
SELECT
    g.name AS group_name,
    e.currency,
    e.category,
    COUNT(*) AS expense_count,
    ROUND((SUM(e.amount_minor)::numeric / POWER(10::numeric, MAX(e.currency_minor_units))), MAX(e.currency_minor_units)) AS total_amount
FROM expenses e
JOIN groups g ON g.id = e.group_id
GROUP BY g.name, e.currency, e.category
ORDER BY g.name, e.currency, total_amount DESC;

CREATE VIEW v_settlements_detailed AS
SELECT
    s.id AS settlement_id,
    g.name AS group_name,
    sender.full_name AS from_user,
    receiver.full_name AS to_user,
    s.currency,
    ROUND((s.amount_minor::numeric / POWER(10::numeric, s.currency_minor_units)), s.currency_minor_units) AS amount,
    s.status,
    s.payment_method,
    s.reference_note,
    s.created_at,
    s.completed_at
FROM settlements s
JOIN groups g ON g.id = s.group_id
JOIN users sender ON sender.id = s.from_user_id
JOIN users receiver ON receiver.id = s.to_user_id
ORDER BY s.created_at DESC;
