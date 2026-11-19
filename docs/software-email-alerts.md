# SoftwareCheck email notifications

Administrators and staff administrators configure **Settings → Email notifications**.
Configuration uses the same Setting keys and `email_settings` category as monitor-app:
`smtp_host`, `smtp_port`, `smtp_user`, `smtp_pass`, `smtp_security`,
`recipient_emails`, `alert_email_enabled`, `alert_email_types`,
`alert_email_severities`, `alert_email_brand`, `alert_email_dashboard_url`.
Each application keeps its own configuration; credentials are not copied between databases.
Leaving the password empty preserves the saved password. Generic settings endpoints mask
the password and reject changes to protected email keys.

Use STARTTLS/587 or TLS/465 according to your mail provider. Certificate verification
remains enabled. Auto mode permits the SMTP server's negotiated transport policy.
Save SMTP configuration, send an explicit test message, then enable notifications.
Enabling notifications discovers existing unlicensed blacklist findings, so review
recipients and approved license exceptions first.

Device inventory, license and violation writes enqueue an asynchronous assessment without
waiting for SMTP. The server also reconciles inventories with current enabled SoftwareCheck
rules every minute using a cursor. It excludes approved license exceptions and unselected severity
levels. Persistent per-device fingerprints suppress repeated inventory uploads and survive
server restarts. Removal followed by rediscovery in a later reconciliation creates a new
incident. Changes that occur entirely between two scans are not observed.

SoftwareMailState atomically stores active fingerprints and an embedded outbox. Events
are transferred idempotently to SoftwareAlertMail before being removed from that outbox.
Database indexes are initialized before processing. Concurrent workers claim a two-minute
lease and send at most ten queued messages per cycle. SMTP retries use exponential delay,
stop after five attempts, and record safe error codes. Accepted recipients are persisted;
partial retries target only remaining recipients. A crash or ambiguous SMTP timeout after
acceptance can still duplicate a message: SMTP cannot guarantee exactly-once delivery.

The sender rechecks current rules, license exceptions, policy and recipients before each
message. Resolved findings and removed recipients are skipped. Disabling alerts clears
the detection baseline and cancels pending messages on the next worker cycle. Restoring
the policy triggers a fresh assessment. No recovery email is sent.

Admin-only endpoints under `/api/alert-email`: GET/PATCH `settings`, GET `preview`,
GET `deliveries` (latest 50), POST `test` (`{ recipient }`, 30-second per-process throttle).
Preview uses synthetic inventory and a sandboxed iframe. Test sends a real message only
when explicitly requested in the UI. Delivery history records status, attempts and safe
failure codes; FAILED messages remain visible for investigation.

Validation: `cd backend; node --test test/softwareEmail.test.js`. Tests use in-memory
models and fake SMTP transports; they do not access a live database or send real mail.
