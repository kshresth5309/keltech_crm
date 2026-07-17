# Placeholder mapping — source-faithful development contract v2

The visible wording in the demand letter and Reminder 1 is retained from the supplied examples. Only variable values are replaced. The final reminder wording is recovered from the supplied legacy `.doc`. Payment-receipt document generation is intentionally excluded.

## Recipient, document and project

| Placeholder | CRM source / rule |
|---|---|
| `{{issue_date}}` | Draft document date; issuance timestamp remains separate |
| `{{customer_name}}` | Booking/customer read model; uppercase display transform for the letter layout |
| `{{customer_address_line_1}}` | Correspondence address line 1 |
| `{{customer_address_line_2}}` | Correspondence address line 2 |
| `{{customer_mobile}}` | Customer primary mobile |
| `{{salutation}}` | Salutation used after “Dear” |
| `{{unit_no}}` | Stable CRM unit number in the source display format |
| `{{floor}}` | Unit floor |
| `{{tower}}` | Unit block/tower |
| `{{project_name}}` | Project master name |
| `{{project_address}}` | Project master address |
| `{{crm_phone}}` | Approved CRM/customer-relations contact number |
| `{{signatory_name}}` | Approved signatory |
| `{{signatory_role}}` | Approved signatory designation |
| `{{signatory_phone}}` | Approved signatory/contact phone |

## Demand and reminder amounts

| Placeholder | Meaning |
|---|---|
| `{{due_pct}}` | Cumulative percentage due at the selected milestone |
| `{{demand_letter_date}}` | Issued demand-letter date used by reminders |
| `{{reminder_no}}` | Reminder sequence shown as First, Second, or Third |
| `{{previous_reminder_dates}}` | Issued prior-reminder dates used by the final reminder |
| `{{payment_days}}` | Reviewed payment period in days |
| `{{payment_days_words}}` | Words form of the payment period, e.g. Seven |
| `{{net_amount}}` | Reviewed net demand amount in Indian number format |
| `{{net_amount_words}}` | Reviewed net demand amount in words, without a duplicated “Rupees”/“Only” where the source wording already supplies it |

The source demand table contains four milestone rows and four adjustment/total rows. Template v2 preserves that layout while filling the milestone descriptions from the selected payment plan:

| Row | Particular | Percentage | Base demand | SGST | CGST | Total |
|---|---|---|---|---|---|---|
| Milestone 1 | `{{r1_particular}}` | `{{r1_pct}}` | `{{r1_demand}}` | `{{r1_sgst}}` | `{{r1_cgst}}` | `{{r1_total}}` |
| Milestone 2 | `{{r2_particular}}` | `{{r2_pct}}` | `{{r2_demand}}` | `{{r2_sgst}}` | `{{r2_cgst}}` | `{{r2_total}}` |
| Milestone 3 | `{{r3_particular}}` | `{{r3_pct}}` | `{{r3_demand}}` | `{{r3_sgst}}` | `{{r3_cgst}}` | `{{r3_total}}` |
| Milestone 4 | `{{r4_particular}}` | `{{r4_pct}}` | `{{r4_demand}}` | `{{r4_sgst}}` | `{{r4_cgst}}` | `{{r4_total}}` |
| Total demand | fixed label | `{{due_pct}}` | `{{gross_demand}}` | `{{gross_sgst}}` | `{{gross_cgst}}` | `{{gross_total}}` |
| Less received | fixed label | blank | `{{received_base}}` | `{{received_sgst}}` | `{{received_cgst}}` | `{{received_total}}` |
| Credit 1 | fixed label | `{{credit1_pct}}` | `{{credit1_base}}` | `{{credit1_sgst}}` | `{{credit1_cgst}}` | `{{credit1_total}}` |
| Credit 2 | fixed label | `{{credit2_pct}}` | `{{credit2_base}}` | `{{credit2_sgst}}` | `{{credit2_cgst}}` | `{{credit2_total}}` |
| Net demand | fixed label | `{{due_pct}}` | `{{net_base}}` | `{{net_sgst}}` | `{{net_cgst}}` | `{{net_amount}}` |

The column and receipt labels use `{{sgst_rate}}`, `{{cgst_rate}}`, and `{{gst_rate}}`. These values are reconciled from the existing unit GST totals rather than hard-coded.

`{{credit1_date}}` and `{{credit2_date}}` replace the two input-credit letter dates shown in the source table. The milestone descriptions and formula labels remain as written in the supplied examples. If another payment plan needs a different number of rows or different wording, it requires a separately approved table variant rather than silently changing this template.

## Selected bank account

| Placeholder | Versioned bank-account field |
|---|---|
| `{{bank_company}}` | Company name |
| `{{bank_name}}` | Bank name |
| `{{bank_account}}` | Full account number |
| `{{bank_ifsc}}` | IFSC code |
| `{{bank_branch}}` | Branch address |

The editor stores `bank.account_version_id`. A database trigger copies these canonical fields into the document-version snapshot so historical drafts retain the account used at the time.

## Approval gates

The templates remain candidate versions. Draft DOCX merging is available for internal review. Net demand uses cumulative tax-inclusive dues through the current milestone less realised receipts, floored at zero; excess receipts remain advance credit and no interest is charged. GST/component allocation remains editable and review-required. Document numbering, legal approval, approved signatory data, issuance, and merged-output visual QA remain blocked.
