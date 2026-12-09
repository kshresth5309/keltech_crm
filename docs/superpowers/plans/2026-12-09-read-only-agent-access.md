# Read-only CRM agent access

1. Test a single-unit lookup with synthetic data. Use exact flat keys and use the
   same status, balance, pending collection, and receipt sources as the CRM.
2. Add a separate OAuth resource for MCP so an agent token cannot be reused as
   a CRM browser session. Bind verified identity to an approved active CRM user.
3. Expose the lookup over HTTPS using a standard MCP SDK. Use a dedicated
   Postgres login that can run the lookup but cannot read tables or update CRM.
4. Verify denied callers, missing units, null vs. zero, and the separate investor
   amount. Pilot Kai on test data; add the WhatsApp client only after verifying
   its channel restrictions. Changes to live integrations are release-only.

Later: add customer details, payment plans, demands, receipts and collection
notes as separately scoped, single-unit tools. No write tools.
