# UI/UX Design Specification

## 1. Design direction
WattWise should feel like a modern energy analytics product: clear, calm, data-focused, and approachable. Use a dark-navy foundation with restrained electric-blue/cyan accents and neutral surfaces. Avoid excessive gradients, glowing effects, or decorative clutter.

## 2. Visual principles
- Clarity before decoration.
- Important numbers should be easy to scan.
- Charts must explain units and time ranges.
- Severity must use text/icons as well as color.
- Maintain generous spacing and consistent alignment.
- Use responsive layouts, not desktop-only fixed widths.

## 3. Suggested design tokens
Treat these as initial design direction; centralize them as CSS variables and tune contrast during implementation.

| Token | Suggested value/use |
|---|---|
| App background | `#0B1220` dark navy |
| Surface | `#111C2E` |
| Elevated surface | `#17243A` |
| Primary accent | `#38BDF8` electric blue |
| Secondary accent | `#2DD4BF` teal |
| Main text | `#F1F5F9` |
| Muted text | `#94A3B8` |
| Border | `#263449` |
| Success | `#22C55E` |
| Warning | `#F59E0B` |
| Critical | `#EF4444` |

Support a light theme if it can be implemented consistently; dark theme is the initial visual target. Check WCAG contrast and do not rely on color alone.

## 4. Typography
Use a clean sans-serif such as Inter or the framework's available equivalent. Use a clear hierarchy:
- Page title: 24–32 px desktop.
- Section title: 16–20 px.
- Body: 14–16 px.
- Supporting labels: 12–13 px.
Use tabular numerals for currency, kWh, and dashboard metrics.

## 5. Navigation and information architecture
Primary navigation:
- Dashboard
- Bills
- Analytics
- Anomalies
- AI Assistant
- Forecast
- Tariffs
- Reports
- Settings

Settings contains profile, preferences, and API key management. On small screens, use a compact navigation pattern with accessible labels.

## 6. Page specifications

### Dashboard
- Greeting and selected time range.
- Summary cards: latest consumption, latest bill amount, daily average, and detected anomalies.
- Consumption-over-time chart.
- Expense-over-time chart or combined selectable metric.
- Recent bills list.
- Recent anomaly/notification panel.
- Clear call to action when no bills exist.

### Bills
- Table/list with billing period, provider, kWh, amount, currency, and verification state.
- Add manually and upload actions.
- Filters and pagination.
- Bill detail/edit view.
- Confirm before deletion.

### Upload review
- Show uploaded filename and extraction progress.
- Display each extracted field in editable controls.
- Mark uncertain/missing fields.
- Provide confirm, retry, and cancel actions.
- Never silently save extraction as verified.

### Analytics
- Consumption and expense trends.
- Period comparisons and daily normalized values where relevant.
- Date range filters.
- Unit and currency labels.
- Short textual insights derived from calculations.

### Anomalies
- Severity, date/period, metric, and status.
- Detail view with observed value, baseline, deviation, rule, and explanation.
- Acknowledge/dismiss actions.
- AI explanation clearly separated from deterministic evidence.

### AI Assistant
- Chat history for the current user.
- Text input and send action.
- Microphone control with visible states.
- Editable transcript before submission.
- Speak-response toggle and stop control.
- Suggested question prompts.
- Clear notice that AI explanations are informational.

### Forecast
- Forecast kWh and estimated range.
- Method, history window, and data count.
- Separate estimated bill cost based on selected tariff.
- Insufficient-data state with guidance.

### Tariffs
- List/create/edit tariff profiles.
- Currency, fixed charge, slab mode, slab boundaries, rates, additional charges, and effective dates.
- Live calculation preview with sample usage.
- Explicit explanation of progressive vs flat slab behaviour.

### Reports
- Select period and report sections.
- Generate and download PDF.
- Show report generation status and errors.

### Settings/API keys
- Profile and display preferences.
- API key name, scopes, created date, last-used, expiry, and status.
- Show raw key only once after creation with copy action and warning.

## 7. Components
Build reusable components for:
- App shell and navigation
- Metric card
- Chart panel
- Bill row/card and bill form
- Upload dropzone and extraction review field
- Anomaly severity/status indicator
- Notification item
- Chat message and composer
- Voice control
- Forecast summary
- Tariff slab editor
- Empty/loading/error states
- Confirm dialog and toast

## 8. Interaction and accessibility
- Every control has an accessible name.
- Forms have labels, validation messages, and keyboard support.
- Focus is visible.
- Charts have a concise text summary or accessible data alternative.
- Do not communicate status by color alone.
- Respect reduced-motion preferences.
- Microphone permission is requested only after a user click.
- Provide listening, processing, error, and playback states.
- Destructive operations require confirmation.

## 9. Responsive behaviour
- Desktop: sidebar plus main content; dashboard cards in a grid.
- Tablet: collapsible navigation and two-column layouts where practical.
- Mobile: single-column cards, compact charts, horizontally safe tables or stacked records, and bottom/compact navigation.
- Avoid horizontal page overflow.

## 10. Content tone
Use plain, non-alarmist language. Say “unusual increase detected” rather than “your appliance is faulty.” Label predicted values as estimates and explain uncertainty in everyday terms.
