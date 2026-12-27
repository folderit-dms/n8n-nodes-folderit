# Changelog

## 0.7.0

- Check folder access with a read-only starter and clearer setup instructions.
- Find or create nested folders and optionally skip or version a matching upload.
- Listen for final file approvals and new eForm records, and read current record fields.
- Exclude eForm creation events from New File. Choose New eForm Record for those submissions.
- Add guided metadata controls alongside existing JSON, select and clear modes.
- Verify built-in approval tasks against the overall result and exact reviewed version.
- Include eForm field edits in Metadata Changed. Review account-wide triggers before upgrading.
- Store date-time metadata as UTC seconds, compare decimal values without rounding and retain HTTP error codes.

## 0.6.0 — 2026-12-16

- Rename the deployment-only credential to Folderit Connection OAuth2 API (`folderitConnectionOAuth2Api`) to meet n8n's strict scanner naming rules. Existing `folderitApi` deployment connections from 0.5.0/0.5.1 require recreation and reselection; standard-cloud `folderitOAuth2Api` connections remain unchanged.
- Stop retired deployment selections before credential access or API requests, with migration instructions. No automatic migration or deletion of saved connections.
- Add a release lint check that disallows inline exemptions, plus migration-boundary tests and an upgrade guide. Keep the official n8n ESLint configuration and all starter/library exports unchanged.

## 0.5.1 — 2026-11-04

Published with provenance and exact-byte verification. The official scanner subsequently rejected the preserved deployment credential name; 0.6.0 provides the required rename and migration. Cloud approval remains separate.

- Use n8n's built-in OAuth2 client-credentials transport and first-save credential test for deployment connections. Preserve the published credential identifier and existing standard-cloud credentials.
- Derive the sibling token endpoint from a validated API URL; remove the custom token exchange, DNS pinning and deprecated credential-test adapter. Keep account-scope checks, anonymous signed-storage transfers and no write replay.
- Group Version UID and Expected Connection Scope under Options. Retain compatibility with older top-level values and update only the separate deployment-aware examples.
- Use n8n's credential `$self` expression context for the derived token URL and preserve hidden 0.5.0 binding fields during normalization. Deployment credentials follow n8n's standard OAuth2 access model, including HTTP Request use subject to allowed-domain settings.
- Validate native standard-demo and Apollo credential tests, selectors and exact downloaded bytes locally. n8n Cloud verification and authenticated Chaffinch acceptance remain outstanding.

## Live workflow-provider validation — 2026-10-28

- Verify a real scheduled Folderit arrival notice in Microsoft Teams, including exact-folder filtering and replay without another message.
- Verify real Teams reminders for upcoming, due-today and overdue documents; skip far-future and missing dates. Replays preserve message identities. A changed Due date starts one new cycle even with overlapping workflow copies sharing the receipt table.
- Verify a controlled send failure leaves its receipt pending and its processing lock held. A fresh replay stops after bounded waiting without repeating the destination action. Normal workflow ledgers remain free and unchanged.
- Update starter-pack validation notes. Optional external SMTP delivery and n8n template-library approval remain separate checks. No connector runtime or npm-version change.

## Workflow template correction — 2026-10-28

- Read the RFC Message-ID from native n8n IMAP `metadata["message-id"]`, including when a message is moved and receives a different mailbox UID. Reject missing or malformed identifiers before processing.
- Verify real IMAP intake in n8n Cloud with two synthetic attachments, downloaded-byte checks, an excluded extension and a repeated message that creates no extra files or receipts.
- Update the current workflow source and separate starter pack. Previously published npm versions and historical customer ZIPs are unchanged.

## 0.5.0 — published, 2026-10-28

- Add deployment-aware Folderit Connection credentials alongside unchanged standard-cloud OAuth2 credentials.
- Verify exact public OIDC discovery before client-secret exchange; bind encrypted sessions to deployment, client and account. Pin public DNS/TLS routing and reject redirects, private destinations and credential forwarding to storage.
- Route every action, selector, polling request and anonymous binary transfer through its selected deployment. Generate links only for the configured browser origin.
- Add Connection/Get, exact-version downloads with byte verification, and PDF previews. Keep all binary operations unavailable as AI tools.
- Scope new polling checkpoints and deployment-workflow receipt keys by deployment and account. Keep the 0.4 customer bundle/exports intact and provide 0.5 variants separately under examples/deployments. Preserve existing cloud credential defaults, checkpoints and cloud receipt keys.
- Add a credential-free read-only deployment example and installation/migration guidance. Standard-cloud and Apollo authenticated read-only acceptance passed. Chaffinch authenticated acceptance and 0.5.0 n8n Cloud availability remain separate checks.

### Customer workflow examples

- Add IMAP/Outlook attachment archiving with persistent receipts, a shared processing lock and actual downloaded-byte verification.
- Add Microsoft Teams arrival notices and document Due-date reminder workflows.
- Add one-time Data Table setup, shared SMTP failure alerts and operator recovery instructions.
- Add 15 tests covering workflow exports and their processing rules. No connector runtime changes.

## 0.4.1 — 2026-10-27

- Record n8n verification and Cloud publication; link the customer setup guide.
- Include three inactive, credential-free starter workflows for attachment archiving, Slack notifications and read-only AI lookup.
- Add setup, permissions, recovery and platform limitations to each workflow.
- No changes to connector runtime operations.

## 0.4.0 — 2026-10-12

- Enable Folderit JSON actions as native n8n AI-agent tools.
- Hide binary upload, version-upload and download actions in the tool picker and reject them before API access in tool execution.
- Preserve all existing operations in normal workflows.

## 0.3.1 — 2026-10-10

- Explicitly leave AI tool support disabled for binary document operations.
- Remove the inline lint exception so the source passes n8n package scanning.

## 0.3.0 — 2026-10-10

- Reject startup or leadership changes without a saved polling checkpoint, avoiding silent rebaselining.
- Verify quiet-poll persistence across restart on n8n 2.42.5 with durable cursors.
- Keep polling sequence comparisons compatible with the ES2019 build target.
- Add file version upload and paginated version history with explicit lock support.
- Add available workflow discovery, dynamic start options, queued start and progress reads.
- Add a polling trigger for new files, folders, versions, record edits, metadata and task events.
- Seed new subscriptions without replaying history; preserve checkpoints on errors and manual previews.
- Resolve version events against the exact historical version and report polling gaps explicitly.

## 0.2.0 — unreleased

- Add account, folder, metadata field and select-option pickers.
- Add file/folder search with stable cursor pagination and explicit limits.
- Add metadata discovery, read, typed update and clear operations.
- Validate field types, select membership, decimal precision and table columns.
- Skip unchanged values and verify saved values without repeating writes.

## 0.1.0 — local prototype

- Add Folderit OAuth2 client-credentials authentication.
- Add file get, paginated list and multipart upload.
- Add streamed file download with credential-isolated signed storage requests.
- Keep pagination page size constant to prevent repeated records when a limit spans pages.
- Add folder create, get and paginated list.
- Add contract tests for upload failure handling, pagination and credential isolation.
