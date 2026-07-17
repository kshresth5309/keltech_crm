# Source-derived document template candidates

These DOCX letter files follow the examples supplied on 15 July 2026. Demand Letter and Reminder 1 retain the supplied wording and original Word layout with only variable values replaced. The final reminder uses wording recovered from the legacy `.doc`. No sample customer, booking, unit, demand, or payment values remain.

They are **development-only candidate letters, not approved letters**. They may be merged into draft DOCX files for internal review, but must not be issued until business/legal review, final calculation rules, document numbering, signatory policy, and visual QA are approved.

## Files

- `demand-letter-template-v1.docx` — preserved source-derived demand candidate.
- `demand-letter-template-v2.docx` — current development demand candidate. It preserves v1 wording and layout while making milestone descriptions and GST-rate labels source-derived and editable.
- `reminder-1-template-v1.docx` — derived from the supplied first reminder example. Its heading accepts reminder sequence 1, 2, or 3.
- `final-reminder-template-v1.docx` — preserved source-derived candidate containing the original recovered wording; superseded for new drafts.
- `final-reminder-template-v2.docx` — current development candidate with the delayed-payment-interest clause removed; other legal language remains unapproved.
- `placeholder-mapping.md` — canonical token contract and review status.
- `source-audit.md` — source handling, differences, and unresolved approvals.

Payment-receipt document generation is intentionally out of scope. Operational receipt evidence and demand allocations remain unchanged because they control balances and reminder eligibility.

The selected bank is a versioned CRM record and is snapshotted into each document version; it is not hard-coded into a template.
