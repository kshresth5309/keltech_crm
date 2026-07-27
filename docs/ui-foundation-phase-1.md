# UI Foundation Normalization — Phase 1

## Scope

This phase normalizes shared UI infrastructure without changing Supabase queries, route guards, role checks, RLS behavior, or module workflows. The application shell and Units route are the implementation pilot. Other modules remain functionally and visually intact until later phases.

## Route inventory and visual audit

| Route | Current composition | Audit notes |
| --- | --- | --- |
| `/login` | Centered authentication form | Clear single task; uses its own panel, field icons, inline error, and submit loading state. Keep outside the application shell. |
| `/auth/set-password` | Authentication form / expired-invite state | Mirrors login but duplicates its shell and field treatment. Candidate for shared auth layout in a later phase. |
| `/dashboard` | Top bar, KPI grids, management tables | Dense and operational, but page heading, role display, empty messages, metric panels, and tables use local patterns. |
| `/units` | Search top bar, heading, filter row, summary strip, table/detail split | Best pilot because it exercises headers, search, filters, badges, table density, loading/error/empty states, selection, pagination, and responsive split panes. |
| `/ledger` | Search top bar, heading, summary, filters, tabs, table/detail split | Closely duplicates Units shell and controls. Preserve until a later module migration. |
| `/collections` | Heading/top bar, worklist controls, table/detail split, workflow drawers | Most workflow-heavy route. Drawer and state patterns are duplicated and accessibility is uneven; migrate after shared primitives settle. |
| `/construction` | Page heading, KPI cards, selector/checklist/action panels, configuration, history drawer | Strong local workflow but uses bespoke badges, cards, loading blocks, and drawer markup. |
| `/notifications` | Heading, KPI strip, search/status toolbar, notification list | Uses pill-like status tabs and card list. Empty and error states are local. |
| `/documents` | Heading, search/filter toolbar, document table, detail/edit drawers | Contains native `window.confirm`, custom drawers, table actions, and status classes. A later migration should adopt `ConfirmDialog` and `DetailDrawer` without altering approval logic. |
| `/document-generator` | Heading, warning banner, search/filter toolbar, action list | Bespoke action cards and state chips. Retain the prominent development warning and role gate. |
| `/document-generator/demand` | Three-step form, calculation table, preview sidebar | Densest form route. Repeated form-section and validation patterns make it a strong later adopter of `FormSection`; no Phase 1 workflow changes. |
| `*` | Redirect to `/units` | Preserved. |

## Cross-application findings

### App shell

- The sidebar exposes all permitted modules through existing role checks, but its mobile breakpoint previously hid navigation with no usable open state.
- User identity and role were isolated in the sidebar footer while pages repeated role pills in their own headings.
- Pages supplied their own top bars, causing inconsistent search, location, and action placement.
- Phase 1 adds a persistent location bar, a user/role area, an accessible mobile navigation trigger, and a content column. Existing permission filters are unchanged.

### Page headers and toolbars

- `page-heading`, specialized heading variants, and multiple toolbar classes repeat the same title/description/actions and search/filter/summary structure.
- Spacing, control heights, and wrapping differ by module.
- `PageHeader` and `ViewToolbar` define the shared composition. Units uses both in this phase.

### Tables and density

- Most data tables reuse `unit-table`, while schedule and mini-ledger tables independently repeat borders, header fills, cell spacing, numeric alignment, and overflow behavior.
- Empty table results are frequently rendered with loading styling, which makes loading and zero-result states indistinguishable.
- The shared `data-table` contract adds explicit density, sticky headers, tabular numerals, restrained hover/selection states, and a keyboard-focusable overflow container. It does not change table data or query behavior.

### Filters and forms

- Labels and selects are generally present, but filter widths and control heights vary. Many generator fields rely on visible text without a shared validation contract.
- Phase 1 defines consistent focus, invalid, disabled, and hover states. `FormSection` provides a future-safe section header/body composition.
- Validation errors should use `role="alert"` when they appear after an action; help text should remain neutral and adjacent to the field.

### Drawers and confirmations

- Multiple feature drawers duplicate backdrop, header, body, and close-button markup. Only some use `role="dialog"`, `aria-modal`, Escape handling, and focus restoration.
- Document deletion still uses native `window.confirm`.
- `DetailDrawer` and `ConfirmDialog` implement consistent semantics, Escape behavior, initial focus, focus restoration, outside-click dismissal, and action areas. Existing workflow drawers are not bulk-migrated in Phase 1.

### Badges

- Status is represented by `status-badge`, construction statuses, mapping badges, document chips, trigger chips, priorities, and version pills.
- Many are useful domain distinctions, but some are used for metadata that could be plain text.
- `StatusBadge` is now shared and keeps a restrained five-tone semantic palette. Use it only for state that affects scanning or action.

### Loading, empty, error, and validation states

- `loading-block` currently covers loading, access denial, and empty results.
- Empty messages range from plain muted text to panels, while errors have no consistent live-region behavior.
- `LoadingState` and `EmptyState` now separate progress from zero results. Units is the pilot. Access-denied views remain unchanged because they are authorization outcomes, not loading states.

### Responsive behavior

- Desktop split panes collapse to stacked panes below 1180px, which is appropriate for dense operational data.
- Below 760px, the old sidebar hid its navigation; Phase 1 replaces this with an off-canvas navigation surface and scrim.
- Units filters become two columns on small screens and one column on narrow mobile. Summary metrics scroll horizontally instead of creating tall decorative blocks. Tables retain horizontal overflow.

### CSS duplication and normalization risk

- The global stylesheet contains more than 3,000 source lines and many selectors are reopened in multiple feature sections. High-repeat families include notification cards, issue rows, mapping rows, drawers, unit tables, metric cards, filters, pagination, and status treatments.
- Values for the same concepts are hard-coded repeatedly: canvas/surface colors, text grays, borders, 6–10px radii, 12–18px spacing, and shadows.
- Phase 1 introduces semantic tokens as a compatibility layer rather than mechanically rewriting the full stylesheet. Later module migrations should replace local values only while that module is being normalized, reducing regression risk.

## Foundation conventions

### Tokens

- Use semantic color tokens (`--color-surface`, `--color-text-muted`, `--color-danger`) rather than naming a literal hue.
- Use the spacing scale from `--space-1` through `--space-8`. Operational controls normally use `--space-2`/`--space-3`; page sections use `--space-4`/`--space-5`.
- Use `--radius-sm` for controls and badges, `--radius-md` for tables/toolbars, and `--radius-lg` only for modal surfaces.
- Use `--elevation-1` for bounded workspace surfaces and `--elevation-2` for overlays. Avoid decorative shadows.
- CSS custom properties document breakpoints, but media queries must continue to use literal lengths because custom properties are not valid in media-query conditions.

### Component use

- `PageHeader`: one per page content area. Put the module name in `title`, one operational sentence in `description`, and only immediate page actions in `actions`.
- `ViewToolbar`: compose search, filters, view actions, and summary. Do not put business results or forms in it.
- `StatusBadge`: use for short workflow states. Do not use badges for dates, counts, IDs, roles in a row, or ordinary metadata.
- `EmptyState`: explain why a result is empty and provide at most one recovery action.
- `LoadingState`: use only while work is pending; provide a specific label such as “Loading units”.
- `FormSection`: group related fields under a concise heading and optional supporting sentence. Keep field validation next to the field.
- `DetailDrawer`: use for contextual inspection/editing that should preserve the underlying list. Supply stable title text and close through `onClose`.
- `ConfirmDialog`: use for consequential or destructive transitions. State the object and consequence explicitly; set `destructive` only when the result is destructive.

### Tables

- Add `data-table` to shared operational tables and set `data-density="compact"` by default.
- Right-align numeric values with `numeric` and rely on tabular numerals.
- Keep row height at 38px for compact operational lists. Use a larger density only when cells require two lines.
- Wrap wide tables in `table-shell`; give the container an accessible label and keyboard focus when horizontal scrolling is possible.
- Row actions must be native buttons or links. A clickable row must also expose a native interactive selection control.

### Interaction and accessibility

- Every icon-only button requires an accessible label; `title` alone is not sufficient.
- Preserve visible `:focus-visible` outlines. Do not remove outlines unless an equally clear replacement is present.
- Disabled controls remain visible and use both the native `disabled` attribute and muted interaction styling.
- Use `aria-invalid="true"` on invalid controls and `role="alert"` for newly surfaced submission/query errors.
- Drawers and dialogs must support Escape, restore focus, identify their title, and declare modal semantics.
- Respect reduced-motion preferences.

## Migration order for later phases

1. Ledger, because it closely mirrors the Units list/detail composition.
2. Collections and Documents, focusing on drawers, confirmations, table actions, and state messaging.
3. Dashboard, Notifications, and Construction, consolidating bespoke status and empty-state patterns.
4. Document Generator and Demand Generator, adopting form sections and validation conventions without changing calculation or generation logic.
5. Authentication layout normalization as a separate, low-risk pass.

## Phase 2 module adoption: Ledger and Collections

Ledger and Collections now adopt the Units pilot composition while keeping their existing query hooks, financial helpers, role checks, receipt mutations, collection mutations, and construction-trigger actions intact.

### Module conventions

- Place `PageHeader` above one `ViewToolbar`; keep search, the complete filter object, reset behavior, and summary totals inside that toolbar.
- Keep filters in a single serializable state object and give the filter group a stable `data-view-filters` key. This is the boundary for future saved-view persistence; persistence is intentionally not introduced in this phase.
- Operational list tables use `table-shell`, `data-table`, and `data-density="compact"`. The overflow region must have a label and keyboard focus, headers remain sticky, and financial cells use `numeric` alignment with tabular numerals.
- Preserve row selection state independently from paging. Unit identifiers and trailing chevrons are native buttons so table selection remains keyboard accessible.
- On mobile, selecting a row changes the module from list to detail. Detail panes expose a visible Back to list action; desktop and tablet retain the simultaneous master-detail layout where space permits.
- Use plain text for ordinary metadata. Reserve `StatusBadge` and domain chips for states that change priority or action, such as booked status, hot work, or a pending construction trigger.
- Contextual actions live in the detail header: View Unit, Record Receipt, Progress, Conversation, and Schedule Follow-up. Generate Demand remains attached to a valid construction trigger so its required trigger identifiers are preserved.
- Collection progress, conversation, follow-up, and receipt forms use `DetailDrawer` and `FormSection`. Validation errors use `role="alert"`; the existing workflow functions remain the only mutation path.
- Query loading uses `LoadingState`, zero-result views use `EmptyState`, and query or mutation failures use the shared alert treatment. Never represent an empty result as loading.

### Financial and workflow guardrails

- Totals continue to call the existing ledger and collection calculation helpers; no amount, due, receipt, or balance formula is duplicated in UI components.
- Receipt actions remain gated by `canManageReceipts`; collection timeline and progress actions retain their existing assigned-work and manager checks.
- Construction demand generation continues to build its URL from the selected trigger key, payment-plan row, and construction progress version. A unit-only shortcut must not be added because it bypasses required workflow context.
- Pagination, row-count selection, selection fallback, query cache refresh, and Supabase/RLS behavior remain feature-owned.

## Workflow slice adoption: Construction, Notifications, Documents, Generator

These routes share one operational lifecycle: construction completion can create collection eligibility, eligibility can produce a demand action, generated documents move through controlled states, and reminders return to the action inbox. UI links may connect those records, but they must never synthesize missing trigger identifiers or bypass role checks.

### Action inbox

- Use `ActionInbox` for a bounded list of workflow actions and `ActionInboxItem` for each actionable record.
- Each item has one lifecycle indicator, compact evidence facts, optional note input, and a footer of contextual actions. Keep the primary transition first and use links for related records.
- Notifications and Document Generator use the same structure; feature-specific mutation functions remain in their route components.
- Always expose the filtered count and the total result count in `ViewToolbar`.

### Construction drill-down

- Drill-down order is milestone, tower, floor, then unit. Changing an upstream selector clears invalid downstream selection through `nextConstructionSelection`.
- Context links may provide `unit` and `milestone` query parameters. The Construction route resolves those parameters only against rows already returned for the signed-in role.
- Progress, payment-link eligibility, and history versions use shared lifecycle indicators. Completion and reopen mutations continue to require the existing notes, reasons, and permission checks.

### Documents and generation

- Document lists use the shared compact table, sticky headers, lifecycle badges, and `DetailDrawer` for facts and version history.
- Add/edit forms use `DetailDrawer` plus `FormSection`. Consequential deletion requests use `ConfirmDialog`; native `window.confirm` is not part of the module convention.
- Demand generation retains its stable trigger key, demand-case predecessor, source calculations, audit versions, and development-only issuance block.
- Context navigation should connect Unit, Collections, Construction, Documents, and Generator records using existing stable identifiers. Never create a unit-only demand-generation URL.

### Read-only and responsive behavior

- Role-aware pages show an explicit unavailable or read-only state instead of hiding workflow context behind loading styling.
- Action inbox evidence collapses from four columns to two and then one/two compact columns; actions wrap to full-width touch targets on mobile.
- Wide document and calculation tables remain horizontally scrollable inside labeled regions instead of forcing page-level overflow.
