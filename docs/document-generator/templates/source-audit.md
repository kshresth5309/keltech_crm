# Template source audit

## Intake and privacy

The supplied documents were treated as examples containing live operational evidence. Only their layout, field intent, and source wording were used. The repository candidates contain no source customer name, mobile, address, unit, demand values, or historical bank account from those examples.

## Demand letter and Reminder 1

Both supplied DOCX examples are one-page A4 letters with a recipient block, subject, demand calculation table, payment request, bank block, CRM contact, payment-already-made caveat, and signatory block. The candidate files retain the source paragraphs, labels, and package layout while replacing variable values with tokens. They do not preserve example amounts or treat the example GST/input-credit calculations as rules. The same source-faithful reminder layout accepts reminder sequence 1, 2, or 3 through an editable placeholder.

## Final reminder

The legacy `.doc` could not be reliably rendered by the available converter. Recoverable text showed references to a demand letter and reminders, a seven-day payment request, contractual remedies, a bank block, and a signatory. The source also contained a delayed-payment-interest clause; that clause is intentionally excluded from candidate version 2 following the user-approved no-interest rule. The modern candidate uses the shared letter layout. Legal review is mandatory.

## Payment receipt

Payment-receipt document generation was removed from the current scope on 16 July 2026. No receipt template or receipt document-type metadata is installed. Existing receipt evidence and allocation history remain untouched because they are inputs to outstanding balances and reminder eligibility.

## Bank selection

The five account options were supplied by the user on 15 July 2026. The UI label is bank name plus the last four digits. Full details come from a versioned bank record and are copied into the generated document snapshot, so later bank-detail edits cannot silently change historical documents.

## Imported payment-plan autofill recovery

The normalized due percentage and due amount columns are empty in the imported payment-plan rows, while their original spreadsheet values remain in `raw_values`. Template v2 uses a document-only, role-guarded read model to recover labelled percentages and base amounts without updating imported rows. GST is accepted only when the cumulative base reconciles to the existing unit tax-inclusive summary; unresolved or inconsistent evidence blocks draft generation instead of becoming zero. Receipt rows are preferred, with the existing unit receipt total used as a labelled fallback when no receipt rows are available. Interest remains zero.

## Approval gates still open

- Corporate letterhead/logo asset and exact typography.
- Current company/project registered addresses and CRM contact.
- Demand/reminder numbering pattern.
- Tax, GST credit, late fee, rounding, allocation, and amount-in-words rules. Interest is explicitly disabled.
- Seven-day payment wording and all contractual/legal remedies.
- Authorised signatory and approval policy.
- Visual comparison of every merged output against an approved reference.
