# Unit investor details

Units shows a read-only Investor / Payable section and filters for active Admin,
Management, and Accounts users. The investor status is independent of the sale
status. Net payable is the Excel allocation to the investor, RC, OC, etc.; it is
not a customer balance, receipt, or payout record.

## Reviewed source

- Private file: `Tower A & B Working- Updated - Investor Names.xlsx`
- Tabs: `Tower-A` and `Tower-B`; row 4 headers: D = Flat No., T = Status,
  U = Investor Name, V = Net Payable (INR).
- SHA-256: `931d91665728126daf219e91e91762cd0b4960b8832fba707a5c10cc8ec92fb8`
- 357 flats, 142 investor names, 57 recorded payables totaling INR 231,178,297.00.
  Three CRM flats are absent: K2-001, K3-003, K4-002. Do not infer values for them.
- Blank cells remain unspecified. A standalone `0` in **status** is unspecified,
  while a numeric zero in **payable** is a recorded amount. Composite status
  values are kept in the database and filterable by component.

## Release-only import

1. Follow the repository release checklist. Apply
   `supabase/migrations/20261209112306_unit_investor_details.sql` in order.
2. On the approved release workstation, set `SUPABASE_DATABASE_URL` privately and
   use the Supabase database CA certificate. Do not send the workbook or the
   database URL to CI, Netlify, or GitHub.
3. Confirm the source and rehearse the insert, readback and rollback:

   ```powershell
   $workbook = 'ABSOLUTE_PATH_TO_THE_REVIEWED_WORKBOOK'
   $sourceHash = '931d91665728126daf219e91e91762cd0b4960b8832fba707a5c10cc8ec92fb8'
   python -m keltech_importer.investor_details $workbook --ca-cert "$keltechCa" --expected-sha256 $sourceHash
   ```

4. Expect the counts and amount above, including three uncovered flats. Repeat
   the same command with `--apply` only during release. It verifies all fields
   against a database readback before committing and refuses an unknown flat or
   a missing previously imported flat.
5. As an authorized user, confirm investor filters and the section in Units.
   As CRM Staff, confirm the fields are hidden. Remove the database URL from the
   shell when done.
