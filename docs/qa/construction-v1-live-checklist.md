# Construction Progress Page v1 Live Checklist

**Implementation date:** 2026-07-13

**Supabase project:** `Keltech-crm`

**Status:** Implementation verified; multi-role manual QA pending profile availability.

## Automated Verification

- [x] Python suite: 36 tests passed.
- [x] Frontend suite: 70 tests passed.
- [x] TypeScript compilation passed.
- [x] Production Vite build passed.
- [x] Migration contracts cover all Construction tables, RLS, RPCs, views, grants, audit triggers, and imported-data mutation denials.
- [x] Construction workflow-model tests cover cascading selection resets, raw/missing floor filters, select-visible behavior, and duplicate-free RPC payloads.

## Live Database Verification

- [x] Migrations 017 and 018 applied successfully.
- [x] Five canonical milestone versions are active.
- [x] All eight Construction operational tables have RLS enabled.
- [x] `record_construction_progress(jsonb)` denies calls without an authenticated permitted app profile.
- [x] Rollback-only admin test: initial completion changed one unit.
- [x] Rollback-only admin test: duplicate completion was unchanged/idempotent.
- [x] Rollback-only admin test: reopen with a reason created a new version.
- [x] Rollback-only admin test: history contained exactly two versions.
- [x] Rollback completed with zero persisted progress records.
- [x] Imported rows remained available: 3,452 payment-plan rows, 2,150 demand rows, and 2,096 receipt rows.
- [x] Collection trigger candidates require current completion, approved link, active effective payment row, and a collection-relevant milestone.

## Admin Browser Smoke Test

- [x] Construction navigation and `/construction` route render.
- [x] All five active milestones load despite the Supabase 1,000-row response cap.
- [x] Tower selection limits the unit checklist.
- [x] K1 / floor 14 shows four units.
- [x] Select visible selects exactly four units and enables progress actions.
- [x] Page has no horizontal overflow at the tested desktop viewport.
- [x] Configuration exposes five existing milestones plus New milestone.
- [x] Payment mapping review loads 150 bounded construction-like rows from the fully paged source set.
- [x] No browser console errors were observed.
- [x] No progress or mapping mutation was submitted during browser QA.

## Required Multi-Role QA

These checks need active live profiles for the specified roles. The project had only one active `admin` profile during implementation.

- [ ] `construction_head`: can open Construction, complete selected units, and reopen with a reason.
- [ ] `construction_head`: cannot edit milestone catalog or approve/reject payment mappings.
- [ ] `management`: can update progress, edit catalog versions, and review mappings.
- [ ] `crm_staff`: can view current progress/history and cannot submit progress changes.
- [ ] `accounts`: Construction navigation is hidden and route access is denied.
- [ ] `legal`: Construction navigation is hidden and route access is denied.
- [ ] inactive/anonymous user: Construction data and RPC operations are denied.

## Advisor Review

- The Security Advisor reports the expected warning for authenticated access to public `SECURITY DEFINER` RPCs. Each Construction RPC revokes default execution, grants only `authenticated`, checks `auth.uid()` and active `app_profiles` role internally, and uses a fixed search path.
- The Performance Advisor reports new indexes as unused because the tables contain no operational progress yet. Do not remove them based on initial statistics.
- Existing project warnings such as leaked-password protection and earlier intentional RPC warnings are outside the Construction implementation scope.
- Advisor reference: https://supabase.com/docs/guides/database/database-linter

## Deferred By Design

- In-app notification delivery/outbox.
- Automatic Collection case or follow-up creation.
- Demand, receipt, or ledger posting.
- Unit, Collection, Ledger, and Dashboard UI integration beyond the new stable database views.
