import { formatCurrency, formatDate } from './format';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildWhatsAppSummary(group, balances) {
  const lines = [`*${group.name}* — Slate Settlement Summary`];
  const ledgers = balances?.ledgers || [];

  if (!ledgers.length) {
    lines.push('No expenses recorded yet.');
  } else {
    ledgers.forEach((ledger) => {
      lines.push('');
      lines.push(`*${ledger.currency} Ledger*`);
      const transfers = ledger.simplified_settlements || [];
      if (!transfers.length) {
        lines.push('Everyone is settled up!');
      } else {
        transfers.forEach((tr) => {
          const upi = tr.to_user?.upi_id ? ` (UPI: ${tr.to_user.upi_id})` : '';
          lines.push(
            `• ${tr.from_user?.full_name} → ${tr.to_user?.full_name}: ${formatCurrency(tr.amount, tr.currency)}${upi}`
          );
        });
      }
    });
  }

  lines.push('');
  lines.push(`View in Slate: ${window.location.origin}/groups/${group.id}`);
  return lines.join('\n');
}

export function printGroupStatement(group, expenses = [], balances = null, timezone = 'UTC') {
  const ledgers = balances?.ledgers || [];
  const generatedOn = new Date().toLocaleDateString('en-IN', {
    dateStyle: 'medium',
  });

  const spendChips = Object.values(group.total_spend_by_currency || {})
    .map(
      (s) =>
        `<div class="kpi"><span class="kpi-label">Total Spent (${escapeHtml(s.currency)})</span><span class="kpi-val">${escapeHtml(formatCurrency(s.amount, s.currency))}</span></div>`
    )
    .join('');

  const ledgerSections = ledgers
    .map((l) => {
      const balRows = (l.member_balances || [])
        .map(
          (mb) => `
          <tr>
            <td>${escapeHtml(mb.user?.full_name)}</td>
            <td class="num">${escapeHtml(formatCurrency(mb.total_paid, l.currency))}</td>
            <td class="num">${escapeHtml(formatCurrency(mb.total_share, l.currency))}</td>
            <td class="num ${mb.net_balance_minor > 0 ? 'pos' : mb.net_balance_minor < 0 ? 'neg' : ''}">
              ${mb.net_balance_minor > 0 ? '+' : ''}${escapeHtml(formatCurrency(mb.net_balance, l.currency))}
            </td>
          </tr>`
        )
        .join('');

      const transferRows =
        (l.simplified_settlements || []).length === 0
          ? `<p class="muted">Everyone is settled in ${escapeHtml(l.currency)}.</p>`
          : `<ul>${l.simplified_settlements
              .map(
                (tr) =>
                  `<li><strong>${escapeHtml(tr.from_user?.full_name)}</strong> pays <strong>${escapeHtml(tr.to_user?.full_name)}</strong> <span class="num">${escapeHtml(formatCurrency(tr.amount, tr.currency))}</span>${tr.to_user?.upi_id ? ` <span class="muted">(UPI: ${escapeHtml(tr.to_user.upi_id)})</span>` : ''}</li>`
              )
              .join('')}</ul>`;

      return `
        <section>
          <h2>${escapeHtml(l.currency)} Balances &amp; Simplified Plan</h2>
          <table>
            <thead>
              <tr><th>Member</th><th class="num">Paid</th><th class="num">Share</th><th class="num">Net</th></tr>
            </thead>
            <tbody>${balRows}</tbody>
          </table>
          <div class="plan">
            <div class="plan-title">Recommended Transfers</div>
            ${transferRows}
          </div>
        </section>`;
    })
    .join('');

  const expenseRows = expenses
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(formatDate(e.expense_date, timezone))}</td>
        <td><strong>${escapeHtml(e.title)}</strong><div class="muted small">${escapeHtml(e.category)} · ${escapeHtml(e.split_method)}</div></td>
        <td>${escapeHtml(e.paid_by?.full_name || '—')}</td>
        <td class="num">${escapeHtml(formatCurrency(e.amount, e.currency))}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(group.name)} — Settlement Statement</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Inter, system-ui, -apple-system, sans-serif; color: #111; margin: 0; padding: 36px; background: #fff; font-size: 13px; }
    header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #111; padding-bottom: 18px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 17px; letter-spacing: -0.02em; }
    h1 { margin: 8px 0 4px; font-size: 24px; letter-spacing: -0.03em; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: #52525b; margin: 26px 0 10px; }
    .muted { color: #71717a; }
    .small { font-size: 11px; }
    .kpis { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
    .kpi { border: 1px solid #e4e4e7; border-radius: 8px; padding: 12px 16px; min-width: 170px; }
    .kpi-label { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a; }
    .kpi-val { display: block; margin-top: 4px; font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 9px 6px; text-align: left; }
    th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #71717a; font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .pos { color: #15803d; font-weight: 600; }
    .neg { color: #dc2626; font-weight: 600; }
    .plan { margin-top: 14px; background: #f7f7f5; border: 1px solid #e5e5e2; border-radius: 8px; padding: 12px 16px; }
    .plan-title { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: #52525b; margin-bottom: 6px; }
    ul { margin: 0; padding-left: 18px; line-height: 1.7; }
    footer { margin-top: 32px; border-top: 1px solid #e4e4e7; padding-top: 12px; font-size: 11px; color: #71717a; display: flex; justify-content: space-between; }
    @media print { body { padding: 18px; } }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="brand">
        <svg width="24" height="24" viewBox="0 0 40 40" fill="none">
          <rect width="40" height="40" rx="10" fill="#111111"/>
          <path d="M9.5 12C9.5 10.619 10.619 9.5 12 9.5H28.1L9.5 28.1V12Z" fill="#FFFFFF"/>
          <path d="M30.5 28C30.5 29.381 29.381 30.5 28 30.5H11.9L30.5 11.9V28Z" fill="#FFFFFF"/>
        </svg>
        Slate
      </div>
      <h1>${escapeHtml(group.name)}</h1>
      <div class="muted">${escapeHtml(group.category)} · ${escapeHtml(group.member_count)} members · ${escapeHtml(expenses.length)} expenses</div>
    </div>
    <div style="text-align:right">
      <div class="small muted">SETTLEMENT STATEMENT</div>
      <div style="margin-top:4px;font-weight:500">${escapeHtml(generatedOn)}</div>
    </div>
  </header>

  <div class="kpis">${spendChips || '<div class="kpi"><span class="kpi-label">Total Spent</span><span class="kpi-val">No expenses yet</span></div>'}</div>

  ${ledgerSections}

  ${
    expenses.length
      ? `<section>
          <h2>Expense Ledger (${expenses.length})</h2>
          <table>
            <thead><tr><th>Date</th><th>Expense</th><th>Paid By</th><th class="num">Amount</th></tr></thead>
            <tbody>${expenseRows}</tbody>
          </table>
        </section>`
      : ''
  }

  <footer>
    <span>Generated by Slate — Split Fair. Settle Smart.</span>
    <span>Exact integer minor-unit ledger · zero rounding drift</span>
  </footer>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 200); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) {
    alert('Please allow pop-ups for this site to print or save the PDF statement.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
