# n8n-nodes-folderit

Folderit document, folder, search, metadata, version and workflow operations, with polling triggers for n8n.

[Version 0.6.0](https://www.npmjs.com/package/n8n-nodes-folderit/v/0.6.0) was published on npm on 16 December 2026. n8n confirmed approval on 18 December. Check the version available in your own instance before using a newer operation. The features below require **0.7.0**. Availability on n8n Cloud depends on separate verification and rollout.

## Get started

Read the [Folderit n8n setup guide](https://www.folderit.com/knowledge-base/connect-folderit-to-n8n/) for credentials, installation and a first workflow.

- **n8n Cloud:** as an instance owner or admin, open a workflow, click **+**, search **Folderit**, select it under **More from the community**, and click **Install**. If it is hidden, enable **Verified community nodes** in your Cloud console's **Instance settings**. See [n8n's installation instructions](https://docs.n8n.io/integrations/community-nodes/installation/verified-install/).
- **Self-hosted n8n:** open your n8n instance's **Settings → Community nodes → Install**, enter `n8n-nodes-folderit`, and install it, subject to your instance settings.
- For a standard Folderit account, select your existing **Folderit OAuth2 API** connection or create one with the client ID and secret supplied by your administrator. For a public custom deployment use [Folderit Connection OAuth2 API](#deployment-connections). Keep credentials in n8n's credential store.

### First successful read

1. Import [Read one file](examples/first-read.json) through **⋯ → Import from File** or add **Manual Trigger** and connect **Folderit**. Choose your credential and account. You do not need a Creator Portal account.
2. Select **File → Get Many**. Pick a folder containing a test document, turn off **Return All**, and set **Limit** to **1**.
3. Execute the step. Check that the output name matches the document. No items usually means there are no visible files directly in that folder. Try another folder or check read permissions.

### New in 0.7.0

Leave test workflows inactive and use a test folder. Before upgrading, check any **New File** workflows that relied on eForm submissions. Use **New eForm Record** for those submissions. Review account-wide **Metadata Changed** triggers for additional eForm field events.

| Goal | How to set it up |
| --- | --- |
| Check a connection | Import [Check folder access](examples/check-folder.json) or choose **Connection → Check Folder**. Pick an account and folder, then execute. The read-only result includes the account, folder, one visible file name and UID, and a next step even when the folder is empty. |
| File by customer and year | Use **Folder → Find or Create Path** under an existing parent. Enter `Acme/2027/Invoices`. Pass the returned `folderUid` to the destination node. Keep incoming binary data on the upload branch. |
| Handle a repeated filename | In **File → Upload → Options → Duplicate Policy**, choose **Upload**, **Skip** or **Add Version**. See [filing rules](#filing-rules). |
| Continue after file approval | Choose **Folderit Trigger → File Approved**. In **File → Download**, map `entityUid` to File UID and `versionUid` to Options → Version UID. This downloads the version that received final approval. |
| Edit a field without JSON | Choose **Metadata → Update**, a field and the matching **Value Input**. A boolean switch, date and time picker, plain text, integer, decimal, calendar date, time and multiple select options are available. |
| Read new submissions | Choose **Folderit Trigger → New eForm Record**. Optionally select the template and direct parent folder. Connect **eForm → Get Record** and map `entityUid` to Record UID to retrieve the current fields. |

### Filing rules

The path action accepts up to 20 levels with 1–255 characters each. Use a relative path with no blank levels, backslashes, surrounding spaces or dot segments. Existing folders are reused. The result lists each level and its UID. If a later level fails, inspect the folders already created before retrying.

**Upload** keeps the original behavior. **Skip** returns the existing file with `skipped: true` even if the bytes differ. **Add Version** keeps the existing file UID. Both upload a new file if there is no match. Matching uses the full file name, including extension, among visible direct children. Multiple or case-ambiguous matches stop processing. Lookup stops at 10,000 entries. Keep writers to the same destination serialized. Concurrent uploads can race between the check and the write. Use receipts for replay protection.

For dates use `YYYY-MM-DD`, for times use `HH:mm:ss`, and for decimals use a point without grouping separators. For **Date and Time**, the node converts the input to UTC and writes whole seconds without a zone. For example, `2026-12-27T14:00:00+02:00` appears in Folderit as `2026-12-27T12:00:00`. Use a timestamp with an explicit offset or `Z` and no fractional seconds. Multiple select replaces the entire selection. Choose **Clear Value** to remove a value. JSON remains available for tables, other arrays and existing workflows.

**File Approved** supports final file resolutions (`fileResolutionApproved`) and built-in approval tasks (`taskAccept`). For tasks, it checks that Folderit reports a completed, successful approval and verifies the latest response against task history. Only the latest successful task decision per file can be confirmed in a poll. A pending review, a rejection or an acknowledgment cannot trigger approval. Custom task methods are excluded. Grant read access to the file and its tasks. The trigger checks up to 1,000 tasks per file and stops on ambiguous reviewed versions. Use `versionUid` to download the exact reviewed version and `id` to prevent duplicate processing. A separate workflow may still be in progress.

**New eForm Record** matches record creation in the [Folderit account audit log](https://api.folderit.com/#tag/Audit/operation/getAccountRecentAuditTrail), including records created by integrations. It excludes edits, restores and file uploads. Filters use the template and parent at lookup time. Changing a filter starts a new baseline. A deleted or inaccessible record can block a poll. Reconcile missed records before resetting. The trigger returns identifiers only. The optional Get Record action retrieves current metadata, which may contain personal data. Apply appropriate n8n execution retention.


## Operations

- File: get details and metadata; list or search files; upload a binary file; add a file version; list version history; download current or exact-version bytes; download an available PDF preview. Exact-version downloads and previews are new in 0.5.0.
- Connection: verify the selected account, check folder access and read one file name and UID.
- Folder: create a child folder, find or create a nested path, retrieve details and list or search folders.
- eForm: retrieve a record and its current fields by entity UID.
- Metadata: list field definitions; read record metadata; validate, update or clear one field.
- Workflow: list available manual starts; queue a selected workflow; read all progress runs.
- Folderit Trigger: new files, folders, versions and eForm records, final file approvals, record edits, metadata changes and workflow task events.
- Account, folder, metadata-field, select-option and workflow pickers use exact IDs.
- List operations support Return All or a result limit and pagination (at most 1,000 pages).
- Downloads stream into n8n binary storage, preserving the file name and MIME type.
- Uploads support non-empty files up to 100 MiB, in 10 MiB parts. Uploads are buffered in memory.

Delete operations and approval-response actions are not included. Workflow task events report task activity; an accepted task does not by itself prove that the whole workflow completed.

## Credentials

Use a Folderit account with API access, including an eligible trial or Tailor account. Obtain your client ID and secret from your administrator. For standard cloud, n8n exchanges these at `https://auth.folderit.com/oauth2/token`. Choose your account from the list or supply its exact UID using an expression.

Credentials belong in n8n's credential store. Never put them in workflow JSON, this repository or npm. Published version 0.4.0 connects to the public `api.folderit.com` service. Version 0.5.0 adds the separate connection described below; existing OAuth2 credentials retain their cloud routing and account selection.

## Deployment connections

The published 0.6.0 connector passed local credential, selector and exact-version download checks on n8n 2.42.5. Its public archive matched the tested build. Check your installation before upgrading.

Folderit Connection uses n8n's built-in OAuth2 client-credentials flow for public single-tenant and custom-domain deployments. Existing standard-cloud OAuth2 credentials retain their original routing.

1. Before upgrading, read [Migrate deployment connections from 0.5.0/0.5.1](MIGRATING-DEPLOYMENT-CREDENTIALS.md). The new machine type is `folderitConnectionOAuth2Api`; old deployment connections must be recreated and reselected. Standard-cloud `folderitOAuth2Api` connections do not need migration.
2. Open a **Folderit** node, choose **Connection Type → Folderit Connection (Cloud or Custom Deployment)**, then create or select its **Folderit Connection OAuth2 API** credential. Some editor versions put Connection Type under **Credential → Setup credential** instead.
3. Enter **API or Documentation URL**, the matching **Client ID** and **Client Secret**, and the deployment's **Browser or Sign-in URL**. The cloud API default is prefilled. Examples below are address configurations, not credentials.
4. Enter the credential's **Account UID** to restrict it to one exact account. Leave it blank only when the client can access exactly one account, or explicitly select an account in each node. A blank node Account UID never chooses the first of several accounts.
5. Save and test the credential. n8n performs the OAuth2 exchange and a standard read test on first save; no Connection/Get bootstrap is required. For a replacement 0.5.0/0.5.1 deployment connection, preserve the original exact account and scope, then save and retest before running workflows. Create a separate credential when changing deployment, account or client keys.
6. Select that same credential in each Folderit action and trigger. Run **Connection → Get** to verify the actual account and inspect the non-secret connection context. Use [deployment-read-only.json](examples/deployment-read-only.json) with an existing test file to verify selectors, downloads and actual bytes.

| Deployment | API/documentation URL | Browser/sign-in URL | Verified authentication origin |
|---|---|---|---|
| Standard cloud | `https://api.folderit.com` | `https://my.folderit.com` | `https://auth.folderit.com` |
| Apollo | `https://api.apollo.folderit.com` | `https://apollo.folderit.com` | `https://auth.apollo.folderit.com` |
| Custom-domain example | `https://api.my.chaffinch.com/#description/introduction` | `https://my.chaffinch.com/en/login/` | `https://auth.my.chaffinch.com` |

The connector normalizes supported documentation URLs and appends `/v2` once. It keeps the browser origin separate: a blank browser URL outside standard cloud omits generated links. API hostnames must follow `api.<deployment-domain>`; the hidden OAuth2 token URL is derived as the sibling `auth.<deployment-domain>/oauth2/token`. There is no configurable foreign authentication endpoint or cloud fallback. n8n manages token exchange, renewal and its transport's network protection.

The deployment credential uses n8n's standard OAuth2 access model. People with access to that saved connection can also select it in HTTP Request nodes, subject to n8n's allowed-domain settings. Folderit permissions and n8n credential sharing still apply. The separate existing standard-cloud credential is unchanged.

**Create a new credential for another deployment, account or replacement client key.** Do not edit a working credential to retarget live workflows. The new deployment type keeps binding guards when present. The old deployment machine ID is retired; follow the migration guide to recreate and reselect affected connections. Existing **Standard Cloud OAuth2 (Existing Connections)** credentials and trigger checkpoints keep their original behavior. Switching a trigger to a new credential deliberately starts a new subscription: reconcile outstanding events before activation.

API calls, selectors, pagination, polling, previews and binary operations use the credential's deployment. For workflows with a shared receipt ledger, set **Options → Expected Connection Scope** in every action from `connectionScope` returned by the earlier Connection/Get step. This checks the action's actual deployment and account before a destination write, including when record IDs overlap. The revised deployment-aware exports include that check. Older exports with top-level Version UID or Expected Connection Scope remain supported; adding the corresponding Options field takes precedence, including an explicitly blank value.

Only public HTTPS hostname configurations with valid certificates are supported; IP literals, nonstandard ports and redirect following are rejected. Request and OAuth2 network protection is provided by n8n's native helpers and runtime policy; this package no longer rewrites hostnames to pinned IP addresses. Do not weaken n8n's network protection to reach a private deployment. There is no proxy or certificate-bypass setting here.

S3 transfers are anonymous. If this deployment returns another storage service, your administrator must supply its **exact public HTTPS origin** in the credential's **Additional Storage Origins**, one per line. Do not paste a signed URL or a wildcard. Storage destinations use their configured HTTPS origin and the native anonymous request helper; Folderit tokens/cookies are not forwarded. External source links and signed storage URLs are not rewritten into browser links or included in sample exports.

**Download an exact version:** run **File → Get Versions**, copy the intended `versionUid`, then use **File → Download** with **Options → Version UID** set to that value. History is checked within a 1,000-version bound and actual downloaded size and any available historical SHA-256 are verified. Output distinguishes `downloadedVersionUid` from the current metadata's `versionUid`. **File → Download Preview** requires `previewAvailable=true` and verifies the returned PDF header. Both are binary actions for ordinary workflow nodes, not AI tools.

Deployment-connection read requests let n8n renew a rejected token. Before a deployment-connection write, a harmless exact-account read verifies access and lets n8n renew authentication; the write itself disables token-refresh retries. A rejected or uncertain write is never automatically replayed. Inspect the destination and receipt before repeating an upload or workflow start.

## Example workflows

For **Folderit Tailor-plan users**, the [current customer workflow guide](CUSTOMER-WORKFLOWS.md) provides six inactive, credential-free exports compatible with published connector 0.4.0:

- IMAP and Outlook attachment archiving with saved receipts, SHA-256 verification of downloaded bytes and protection against overlapping runs.
- New-document notifications and Due-date reminders in Microsoft Teams.
- Shared failure emails and one-time receipt-table setup.

Version 0.6.0 has [updated individual deployment-aware variants](examples/deployments/CUSTOMER-WORKFLOWS.md) under `examples/deployments/`. The separate `Folderit-n8n-deployment-workflows-0.5.0.zip` remains a historical 0.5.0 export and requires the migration described above. They include Connection/Get and action scope guards. The existing public download bundle and legacy exports are preserved for 0.4.0 users.

The [single-import starter pack](Folderit-n8n-library-starter-pack.zip) provides three standard-cloud workflows with embedded manual receipt-table setup, workflow images and recovery notes. [Setup and validation status](templates/README.md). Fresh import and table creation/reuse passed. Real IMAP intake, exact downloaded-byte verification and duplicate replay also passed in n8n Cloud; the current starter pack includes the native IMAP Message-ID correction. Real Teams arrival notices, Due-date reminders, replay suppression, a changed-date overlap and controlled send-failure blocking also passed in n8n Cloud, with independent reads of the actual messages. Optional external SMTP remains unverified. The n8n library offers [IMAP attachment archiving](https://n8n.io/workflows/21947-archive-imap-email-attachments-to-folderit-with-verified-data-table-receipts/) and [Teams due-date reminders](https://n8n.io/workflows/22396-send-folderit-document-due-date-reminders-to-microsoft-teams-with-receipt-tracking/). The Teams arrival example remains available by direct import. The ZIP contains the original setup notes from November.

For procurement teams, the [supplier-certificate intake example](examples/SUPPLIER-CERTIFICATE-INTAKE.md) adds permitted-format and recorded-expiry checks, actionable Teams notices, and the same receipt recovery controls. Its separate Cloud acceptance on 3 November 2026 verified actual messages, scheduled polling, repeated/overlapping events and controlled failure quarantine. This example is available by direct import. The revision of template 22274 was declined for the library. The three-workflow starter pack is preserved.


These use n8n Data Tables and require your own Folderit connection plus the mailbox or Teams connection for the chosen task. SMTP is needed only for optional email failure alerts. Read the setup and recovery instructions before activation. An uncertain external result holds processing for inspection; there are no automatic upload/message retries. Template publication does not verify your account's permissions or destination.

The three simpler starters remain available for learning. Three downloadable starter workflows include setup notes and configurable placeholders. They import inactive and contain no saved credentials or pinned results. Configure and test them in your own instance before activation; they are not yet published in n8n's template library.

- [Archive email attachments in Folderit](examples/email-attachments-to-folderit.json): split and filter attachments, upload them and verify the stored file details. Configure IMAP and Folderit credentials. Replays can create duplicates; recovery instructions are included.
- [Notify Slack about new Folderit files](examples/folderit-new-files-to-slack.json): poll for file arrivals, read current details, optionally filter one parent folder and send a notification with the audit UID. Includes instructions for adapting the final action to Microsoft Teams. Cross-execution deduplication is a separate production concern.
- [Read-only AI document lookup](examples/folderit-ai-document-lookup.json): search names in a fixed folder and retrieve details through real Folderit tools. The supplied local Ollama model requires no AI API key. Cloud requires a reachable model provider; `127.0.0.1` on your computer is not reachable from n8n Cloud.

To import a file, download its raw JSON from GitHub, then open an n8n workflow's **⋯** menu and choose **Import from File**. Open the workflow's yellow setup notes before selecting credentials or executing it.

**List a folder:** Manual Trigger → Folderit / File / Get Many. Set the account and folder UIDs, select the credential and execute. Each file becomes a separate output item.

**Create a client folder:** Manual Trigger → Folderit / Folder / Create. Supply the parent folder UID and name. Enable Return Existing Folder if a same-name existing folder should be reused.

**Test a document round trip:** import [document-roundtrip.json](examples/document-roundtrip.json), set your account and test parent-folder UIDs in **Test Settings**, and select your Folderit credential in each Folderit node. It creates a test folder, uploads synthetic text, gets the file, downloads it and extracts the text. Compare `downloadedText` with the original `text` in Test Settings. Each execution uploads a new file; this is a smoke test, not the controlled-release/idempotency template. In CLI development mode n8n names the node `CUSTOM.folderit`; the distributed example uses the installed package name `n8n-nodes-folderit.folderit`.

**Search and read metadata:** import [search-and-read-metadata.json](examples/search-and-read-metadata.json), fill Search Settings and select your credential in both Folderit nodes. Search returns one item per matching document; metadata reads return one item per assigned field. No matches or no assigned metadata return no output items.

## AI-agent tools (0.4.0)

Connect **Folderit** to an **AI Agent** node's Tool input. Select a resource, operation and credential; keep the account and any required scope fixed. Use n8n's **Let the model define this parameter** control only for values the agent should supply. Each tool performs the operation you configure. Use a read operation for a read-only assistant; do not give an agent a write operation unless you intend to allow it.

File Upload, Add Version, Download and Download Preview require binary workflow data and are excluded from the tool operation menu. They also fail before any API call if forced into a tool through edited workflow JSON. Use ordinary Folderit nodes for these actions.

Import [document-roundtrip-with-ai.json](examples/document-roundtrip-with-ai.json) for a complete demonstration. Fill the two UIDs in Test Settings and select your Folderit credential in all five Folderit nodes. Install [Ollama](https://ollama.com/download), run `ollama pull qwen3.5:4b`, and select an Ollama credential with Base URL `http://127.0.0.1:11434` in Ollama Chat Model. No AI API key is needed when both apps run directly on the same computer. Docker/remote hosts need their own reachable Ollama address.

The workflow uploads synthetic text, retrieves and downloads it, then asks the AI Agent to retrieve the new document's details through its Folderit tool. Check `downloadedText`, then the AI Agent's `intermediateSteps` tool input/result and final name/UID. The local model is about 3.3 GB; download before recording. Execution time depends on hardware. On 2026-10-12 the complete workflow passed on n8n 2.42.5 with Ollama qwen3.5:4b: a real tool call used the uploaded UID, returned matching details, and the downloaded text matched exactly. No output was pinned or mocked.

## Search and typed metadata

File and Folder Search support a query, selectable search fields, parent-folder, extension and document-number filters. At least one query/filter is required. Results use the server's `searchAfter` cursor with UID as a tie-breaker. Limits are 10,000 results and 100 pages; a capped Return All operation fails explicitly rather than silently truncating.

For Metadata / Update, select the exact field and record UID, then use **JSON Value**, **Select Option** or **Clear Value**. JSON examples: `"Approved"`, `42`, `false`, `"2026-10-10"`, `["first-option-uid", "second-option-uid"]`. Decimal strings preserve precision; datetime strings require an explicit timezone. Table values use `{"rows":[[{"key":"column_key","value":"text"}]]}` and are validated against the field's actual column schema. Unknown fields/options/types and invalid values are rejected before saving. User/entity values are exact UIDs, with access enforced by Folderit.

Updates replace the selected field's values only. An unchanged value causes no write; successful writes require a matching readback. Clear uses explicit null. Locked files may require an existing File Lock ID; locks are never overridden. If verification fails after a write, inspect the record before retrying. The node never repeats the write to repair stale readback. These checks do not make concurrent writes atomic.

## Versions and workflows

**File / Add Version** takes incoming binary data and an existing file UID. It keeps the document identity and uses the same multipart upload protections and 100 MiB limit as a new upload. Supply an existing File Lock ID if needed. **Get Versions** returns each historical version separately, including `fileUid` and `versionUid`, with a 10,000-result safety limit. Check version history before retrying an uncertain upload completion.

**Workflow / Start** refreshes the record's manual-start options before submitting the chosen `workflowUID::triggerID`. Output `queued: true` means accepted for processing. Use **Get Status** to read progress afterward; multiple runs of the same workflow are preserved. Starts are not automatically retried or idempotent. Inspect progress before repeating an uncertain start.

## Polling triggers

Choose the account, event and optional exact record UID in **Folderit Trigger**, then set its polling interval. Publish/activate the workflow in your n8n instance to start scheduled polling. Initial activation establishes a baseline; it does not import old history. Changing the account, credential ID, event or record filter starts a fresh baseline. Manual testing previews up to ten recent matching events without consuming the scheduled checkpoint.

**Metadata Changed** also recognizes eForm field events (`entityMetaNew`, `entityMetaValue` and `entityMetaDelete`) starting in 0.7.0. An existing account-wide trigger can receive more events after upgrading. Check the record filter before enabling any downstream writes.

Each output has a stable audit `id`, `auditUid`, sequence `auditId`, `event` and `entityUid`. Version events additionally carry the exact historical `versionUid` and version details. Task events include `taskUid`; metadata events include `metaUid`. Arbitrary audit payloads are not exposed. Use Get or Metadata / Get afterward when current record values are needed.

The trigger reads the account's recent audit log in descending sequence order, scans at most 1,000 audit rows per poll, and emits new matching events oldest first. Version enrichment scans at most 1,000 versions per file and fails if the exact version cannot be found. It never substitutes the current version. Failures leave the checkpoint unchanged. Filtered non-matching events still advance a successful poll's checkpoint.

Poll at least hourly and use a shorter interval on busy accounts. This implementation uses the API's default one-day audit window; interruptions longer than 23 hours and backlogs beyond the scan limit stop with an explicit error. Reconcile missed events first, then recreate the trigger node to establish a new baseline. It does not use the unverified GET-body sync cursor from the Zapier candidate. Sequence polling assumes the service exposes events in sequence order; delayed lower-sequence events and audit access changes need separate reconciliation. On n8n runtimes using legacy workflow static data, quiet polls may only update memory until an event starts an execution. A restart without a saved checkpoint now stops with a reconciliation error instead of silently establishing a fresh baseline. Long quiet periods on legacy runtimes can still require reconciliation after restart. Quiet-poll persistence was verified on self-hosted n8n 2.42.5 with durable polling enabled (configuration below); the package is now approved for Cloud, but we have not independently repeated this quiet-poll persistence test in a fresh Cloud instance. Polling is not an exactly-once delivery guarantee: downstream retries can repeat actions, so use the audit UID with a durable deduplication ledger for consequential work.

Import [watch-file-versions.json](examples/watch-file-versions.json) for a credential-free starting point. Select your account, optional file UID and credential before activation.

## Tested polling configuration

Action nodes and the polling trigger were tested on self-hosted n8n **2.42.5**, Node **24.21.0**. To persist quiet polling checkpoints on that tested runtime, all four settings were enabled before starting n8n:

```sh
N8N_SCHEDULER_ENABLED=true
N8N_SCHEDULER_POLL_TRIGGERS_ENABLED=true
N8N_USE_WORKFLOW_PUBLICATION_SERVICE=true
N8N_POLLER_DURABLE_CURSORS_ENABLED=true
```

A quiet poll saved its cursor with zero workflow executions; restarting n8n preserved that cursor and subsequent quiet polls advanced its timestamp with no errors. These are version-specific runtime settings, not a claim of compatibility with every n8n deployment. Cloud administrators control their runtime configuration. The trigger uses n8n's public polling context API and fails explicitly when a restart has no saved checkpoint. Reconcile missed activity before deliberately establishing a new baseline.

## Development

Use a current Node.js 24 LTS release.

```sh
npm ci
npm run build
npm run lint
npm run lint:release
npm test
npm run dev -- --custom-user-folder ../work/n8n-folderit-local
```

The downloadable starter package has a separate, read-only check (Python 3.9 or later):

```sh
python3 scripts/check-library-package.py
python3 -m unittest discover -s tests -p 'test_*.py'
```

CI checks that the committed ZIP matches every source file, local guide/image links resolve, manifest details match, and all four included workflow exports remain inactive with public configuration placeholders and no saved credential references, trigger state or pinned results. These packaging checks do not replace live provider acceptance. After deliberately changing files in `templates/`, rebuild with `python3 scripts/build-library-package.py`, then rerun the checks before committing the ZIP.

The development command runs a local n8n instance with the connector loaded. Initial n8n owner setup and real Folderit credentials are required for live testing. Keep the local instance bound to localhost. Do not commit its database or credentials.

## Error handling and limits

Writes are not automatically retried. A lost upload-completion response may mean the file was created: inspect the destination before repeating it. Failed part transfers attempt to abort unfinished uploads. A failed abort requires checking the upload state with Folderit. OAuth credentials are never attached to signed storage upload or download requests. Legacy cloud credentials accept HTTPS Amazon S3 URLs. The new Folderit Connection also supports explicitly configured, independently validated public storage origins.

If Folderit rejects a request, confirm the account UID, permissions and node inputs. For rate limiting, slow the workflow and retry reads after the server's waiting period. Use business-level document IDs or an external ledger to prevent duplicate uploads. n8n's execution history can contain document data returned by the API; configure retention appropriately.

## Validation status

TypeScript build and n8n lint pass. The 0.4.0/customer-workflow baseline passed 61 tests; the 0.5.0 acceptance results and remaining live-deployment checks are recorded in RELEASE-CHECKS.txt. On 2026-10-27, fresh n8n Cloud 2.45.4 installed verified Folderit 0.4.0 and completed a real 75-byte UTF-8 folder/upload/read/download test with independent byte verification. Receipt-table setup also passed on Cloud. Native 2.42.5 tests covered repeated/overlapping synthetic uploads, interrupted-result blocking across restart, manual recovery, actual scheduled Folderit arrivals, expiry receipts and Error Trigger delivery to a local SMTP sink. Teams transport was stubbed in those earlier tests. On 28 October 2026, real IMAP intake and Teams arrival/reminder delivery passed on n8n Cloud 2.46.0, including independent byte/message verification, replays, a changed-date overlap and controlled failure blocking; optional external SMTP remains unverified. See [customer-workflow validation and limits](CUSTOMER-WORKFLOWS.md#validation-completed-on-27-october-2026). On 2026-10-10, native n8n 2.42.5 executed the complete round-trip workflow using the actual Folderit OAuth credential and built-in binary nodes. The downloaded 79-byte UTF-8 test content matched exactly, including its non-ASCII character; filename and MIME type were preserved. A separate read-only download also passed after the cached token was marked expired, verifying native token renewal.

Version 0.2.0 passed native document search, integer metadata write/readback, unchanged-value suppression and clear verification. A separate live read confirmed cleanup. Account/folder/metadata picker calls and folder search passed through the live helper harness. Other metadata types have contract tests but have not all been exercised in live n8n workflows.

Version 0.3.0 passed native version upload, exact 80-byte download comparison, manual workflow start and workflow/history reads. The tested workflow contained only a conditional step, so no approval request or notification was sent. A live helper poll emitted the exact new version once, and a native scheduled workflow resumed the captured checkpoint and emitted the same event. Checkpoint persistence and no replay after restart were verified after an emitted event.

Local owner setup is complete. Browser testing verified the existing OAuth credential, account and metadata-field selectors, a complete read-only download/extraction workflow with the exact 80-byte UTF-8 test content, and manual trigger preview with the exact historical version. The icon loads from the installed archive. Folder, select-option and workflow pickers also passed in the editor, including select labels and exact workflow start-option resolution without executing writes. The packed npm archive was installed offline into the n8n community-node directory, and a native read/download workflow passed with identical bytes. The public npm 0.3.0 package was subsequently installed from the registry: all 39 files matched the tested archive, and a native read/download execution returned the exact expected 80 bytes. The earlier API harness also passed folder/file lists. The tooling dependency advisory has been assessed; upstream fixes and public-release checks are tracked in RELEASE-CHECKS.txt.

## Public release

GitHub repository: https://github.com/folderit-dms/n8n-nodes-folderit

The [0.6.0 release build](https://github.com/folderit-dms/n8n-nodes-folderit/actions/runs/42251321416) matches the [published package](https://www.npmjs.com/package/n8n-nodes-folderit/v/0.6.0). [View provenance](https://search.sigstore.dev/?logIndex=3721237994). The readme inside that archive predates publication.

Version 0.3.0 was built and staged by the included GitHub Actions workflow using npm trusted publishing and provenance, then approved by the maintainer with 2FA. [Release build](https://github.com/folderit-dms/n8n-nodes-folderit/actions/runs/38058519315) · [Provenance](https://search.sigstore.dev/?logIndex=3187253309).

Version 0.3.1 did not expose Folderit as an AI tool. Version 0.4.0 adds native AI-tool support for JSON operations while keeping binary upload, add-version and download operations in normal workflow nodes. Both releases passed the official scanner, including provenance verification. [0.4.0 release build](https://github.com/folderit-dms/n8n-nodes-folderit/actions/runs/38228293407) · [0.3.1 patch release build](https://github.com/folderit-dms/n8n-nodes-folderit/actions/runs/38060180424).

n8n confirmed successful verification and publication on n8n Cloud on **27 October 2026**, after automated and manual review. Customers install it by searching **Folderit** in the canvas node panel. [Customer setup guide](https://www.folderit.com/knowledge-base/connect-folderit-to-n8n/). The npm README included with 0.4.0 predates approval, and the immutable 0.5.0 archive contains the pre-publication README. This repository records the current publication status.

Version 0.5.0 was published on **28 October 2026**. [0.5.0 release build](https://github.com/folderit-dms/n8n-nodes-folderit/actions/runs/40656380108) · [0.5.0 provenance](https://search.sigstore.dev/?logIndex=3535417578).

## References

- https://api.folderit.com/
- https://www.folderit.com/knowledge-base/application-programming-interface-api/
- https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes

## License

MIT
