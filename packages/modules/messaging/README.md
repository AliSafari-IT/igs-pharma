# @igs/module-messaging

The back-office e-mail centre (igs-pharma#298): templates the staff write, the welcome mail, and sends to
one customer, a list or every customer, now or scheduled. Page **Admin › E-mails** (`/emails`).

- Tables (schema `messaging`): `templates`, `template_texts` (NL/FR/DE/EN, Dutch fallback field by field),
  `campaigns` (one send of a template to an audience) and `deliveries` (one mail to one customer).
- Categories: `system` (sent by an event: `welcome`), `service`, `promotional`, `newsletter`. The last two
  reach only customers whose latest `marketing_email` consent is granted: checked when the send is made and
  again per mail. The layout, validation and starter copy are pure, in `@igs/config` (`email.ts`), so the
  back-office preview and the worker render the same HTML.
- Commands: `saveTemplate`, `archiveTemplate` (`messaging.templates.manage`), `createCampaign`,
  `cancelCampaign` (`messaging.campaigns.send`, the owner), `sendTestEmail` (to the staff member asking).
  Audited with identifiers and counts, never addresses or texts.
- Worker (`registerMessagingJobs`): `messaging.campaign.queued` sends a campaign;
  `identity.customer.registered` sends the welcome mail once per customer; a minute job starts scheduled
  sends and resumes unfinished ones. Mails are claimed with a lease (`claimed_at`) and tried three times.
  The sender is injected (only the worker imports `@igs/mail`).
