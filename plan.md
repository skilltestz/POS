# Plan — Clinic-CRM

## ✅ Completed (Previous Sessions)

### Phase 0–2: Report Infrastructure + Sale-Counselor + Complimentary Reports
### Database P0: POS Atomicity (idempotency_keys, RPC, approvals)
### API & Frontend: /api/pos/save, approvals page Refresh button
### Feature C: Import Template Redesign — 16-col structure, reference sheets, date parser, validation, confirm modal + cascade, product-type & amount-type pages, barcode_id migration

---

## 📌 Pending Actions (Non-Code)

### RISK-5: Permission `frontend_customers_storage`
- Go to Backend > Manage Users → tick `frontend_customers_storage` per user (manual, no bulk SQL needed)

---

## 🔧 Wave 5 — SKU & Bundle Management Overhaul

### Feature A: Category / Group / Type CRUD Enhancement
Scope: `app/(backend)/backend/skus/[kind]/categories/page.tsx` + groups + types (same files for bundle)

**A1 — Edit Modal** (all 6 files: 3 SKU [kind] + 3 Bundle)
- Add Edit button next to status badge
- Modal form: name, parent selector, status toggle
- Save → DB update → reload

**A2 — Dropdown Label Fix**
- Groups dropdown: show category name only → `Injection` (remove code prefix)
  - Currently: `BC001 — Injection`
- Types dropdown: show `Category - Group` format → `Injection - Botox`
  - Currently: `ST001 · Botox (Injection)`
- Bundle Groups dropdown: same fix (`code — name` → name only)
- Bundle Types dropdown: must also load categories to build `Category - Group` label

**A3 — Table Column Update**
- Groups table: reorder → Unique ID | Category | Group | Status (already done in Bundle Groups ✓)
- Types table: Unique ID | Group | Type | Status (already done in Bundle Types ✓)
- SKU [kind] groups table: confirm Category column shows name only (not `unique_code · name`)

**A4 — Bulk Create** (textarea, no limit on rows)
- Textarea: one item name per line (unlimited rows — no 10-item cap)
- Category bulk: no parent needed, just names
- Group bulk: select Category first, then paste N group names
- Type bulk: select Group first, then paste N type names
- Auto-generate codes sequentially per existing pattern
- Submit → parse → validate → batch insert → reload

**A5 — Pagination** (10 items/page)
- Reasoning: performance + readability for large lists
- State: `page`, `pageSize = 10`, `totalCount`
- Query: client-side slice (data already loaded) or `.range()` if list is large
- UI: "Page X / Y (Z items)" + Prev / Next buttons
- All 9 pages: 3 SKU [kind] (categories/groups/types) + 3 Bundle + (units if applicable)

---

### Feature B: Bundle Navigation Restructure
Scope: `app/(backend)/backend/bundle/page.tsx`, `app/(backend)/layout.tsx`

**B1** — Move Bundle Management: create `/bundle/management/page.tsx` (move from current `/bundle/page.tsx`)
**B2** — Create new `/bundle/page.tsx` wrapper with 4 nav buttons:
  - Bundle Category → `/backend/bundle/categories`
  - Bundle Group → `/backend/bundle/groups`
  - Bundle Type → `/backend/bundle/types`
  - Bundle Management → `/backend/bundle/management`
**B3** — Update sidebar nav: "Bundle" link → `/backend/bundle` (wrapper), show 4 sub-items on expand

---

---

## 📋 Implementation Order

1. **A5** Pagination (simple, unblocks all pages)
2. **A2** Dropdown labels (pure UI, no DB change)
3. **B1–B3** Bundle navigation (small, isolated)
4. **A1** Edit modal (6 files, medium)
5. **A4** Bulk create (6 files, medium)
6. **A3** Table column cleanup (verify/fix)
7. **C3** Date parser utility
8. **C1** Template headers + sample rows
9. **C2** Reference sheets (needs DB fetch at download)
10. **C4** Validation updates
11. **C5** Confirmation modal + cascade logic
12. **C6** Product + Amount import

---

## 🐛 Issues Found in Junior's Code (fix during implementation)

| File | Issue | Fix |
|---|---|---|
| `bundle/groups/page.tsx:72` | Dropdown shows `code — name` (`BC001 — Injection`) | Show name only |
| `bundle/types/page.tsx:72` | Dropdown shows `code — name` for groups; no category context | Load cats, show `Category - Group` |
| `bundle/types/page.tsx:9` | `BundleGroup` type missing `category_id` field | Add `category_id` for join |
| All bundle pages | `(sb as any)` cast — bypasses TS type safety | Use typed Supabase client |
| `import/service-type` | `doImport()` runs immediately — no confirmation | Add C5 modal |
| `import/service-type` | Only 10 columns — missing date/status/visibility/remark | C1 expansion |
| `[kind]/categories` | Single-item create only, no bulk | Add A4 bulk textarea |
| All CRUD pages | No pagination — loads full list | Add A5 pagination |

---

## ✅ Acceptance Checklist

### Feature A
- [ ] Edit modal works on all 6 pages (3 SKU + 3 Bundle)
- [ ] Group dropdown shows category name only
- [ ] Type dropdown shows "Category - Group"
- [ ] Bulk create: unlimited rows, auto-generates codes
- [ ] Pagination: 10/page, Prev/Next, shows page count

### Feature B
- [ ] Bundle wrapper page with 4 buttons
- [ ] Sidebar links correctly
- [ ] Management page at new path `/backend/bundle/management`

### Feature C
- [ ] Template has 16 columns (A–P), order correct
- [ ] Reference sheets downloaded with template (live DB data)
- [ ] Date parser: all 4 input formats handled
- [ ] All columns trimmed before validation
- [ ] Confirmation modal shows new Cat/Group/Type with checkboxes
- [ ] Cascade skip works (uncheck Category → children skipped)
- [ ] Product-type + Amount-type updated

### General
- [ ] Build passes (`npm run build`)
- [ ] No new `(sb as any)` casts added

---

## 📋 Future Backlog (P3+)

| Feature | Status | Note |
|---|---|---|
| Real-time subscriptions | 📋 Backlog | Supabase `.on('*')` for transaction/wallet push. **Alert if requested.** |
| Optimistic lock (approval) | 📋 Backlog | `updated_at` version check. Low priority. |
| TypeScript types sync | 📋 Optional | Run `generate_typescript_types` if needed. |
