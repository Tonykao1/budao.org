# MY GRASS CLOUD — Phase 1 engineering release gates

Date: 2026-12-02. This is a **development milestone**, not a production cloud-sync launch.

## Included in this milestone
- Client-only non-exportable AES-256-GCM key derived from a recovery phrase using PBKDF2-SHA256 (310,000 iterations) with per-vault random salt. The server stores only a random-salt descriptor and an authenticated encrypted verifier. Losing the recovery phrase makes remote data unrecoverable; there is no password reset that decrypts ciphertext.
- Ciphertext sealed with authenticated data binding **resident ID, record type, and record ID**. Private original-voice audio can be encrypted in 2MiB chunks with owner, audio ID and chunk index in the authenticated data.
- Encrypted **text/metadata records** up to 24KiB each; server stores opaque ciphertext and integrity digests and enforces compare-and-swap revisions on every modification. Tombstones prevent silent resurrection. New rows are capped at 256 per owner through a DB trigger.
- An explicit, one-cycle sync coordinator that compares cloud/local revisions, downloads then verifies authenticated ciphertext, and pushes only dirty records. It retains conflicts, leaves failed transfers dirty and never calls itself on page load. Local adapter must provide *atomic IndexedDB stageRemote and markSynced operations* when integrated into the workstation.
- Owner determined from the existing verified pasture cookie and **activated step-card** entitlement. No user ID accepted from client as an authority. The API reuses the existing Vercel function via `/api/my-grass-cloud`.
- Migration file `db/migrations/my-grass-cloud-phase1.sql`, **not automatically executed**. Automated tests use synthetic values only.

## Resumable original-voice transport (protocol-only)
- `my-grass-cloud-audio-transfer-v1.js` provides explicit upload/download coordination with 2MiB AES-GCM encrypted chunks. Ciphertext and its manifest are stored in a caller-provided **durable local checkpoint journal** before the first network transfer. A retry checks existing authenticated cloud chunks and resumes without modifying the original voice.
- The manifest includes SHA-256 of the complete original and encrypted chunks. Checkpoint ciphertext is decrypted and verified against the original before upload. Download authenticates every encrypted chunk and checks the original SHA-256; a **save-if-absent** adapter must forbid overwriting any existing recording.
- The remote object-store adapter, server-side signing/authorization, object-storage checksums, and durable IndexedDB journal are **interfaces only** and have not been configured. Tests run against synthetic fake object storage.
- This does not yet make real cross-device audio storage available to users.


## Phase 1.1 implemented: browser adapter and offline object signing
- `my-grass-cloud-idb-v1.js` now implements an **owner-scoped IndexedDB database** for private local folio copies, transactional optimistic-revision edits, atomic remote staging and acknowledgement, immutable resumable encrypted-audio checkpoint records, and `saveIfAbsent` original-voice recovery. Every operation checks the caller-provided current verified resident identity. No network operations are initiated by this module.
- An independent synthetic IndexedDB transaction harness tests local CAS abort behavior, owner isolation, write-once audio recovery, logout/fail-closed semantics and two browser instances exchanging ciphertext via the cloud protocol. **Real Safari/Chrome device validation remains required.**
- `api/_security/my-grass-r2-presign.js` implements offline AWS Signature V4 signing for immutable, content-addressed, owner-scoped R2 paths, GET/HEAD/PUT, bounded short expiration, and a PUT signature that binds Content-Length and SHA-256 checksum headers. It is **not connected to a public or authenticated endpoint**. No R2 account, credentials, bucket, charges, signed links or uploads have been created.
- **Before enabling:** verify Content-Length and `x-amz-checksum-sha256` browser behavior against real R2, restrict R2 bucket CORS to BUDAO's HTTPS origin and required headers, prove signed URLs cannot be abused, and implement server-side per-user plus *global* quota reservation and audited ciphertext verification. Presigned URLs are bearer credentials until expiration; never log them or put them in analytics.
- This milestone uses the existing repository's test/build path. A green Preview is a code validation result, not an active cloud-sync service.

## Phase 1.2 implemented: owner-gated private audio reservation API
- `my-grass-cloud-audio-handler.js` is dispatched **only after** the existing authenticated resident + activated-card check in the cloud API. Upload and download URLs require an additional explicit `MY_GRASS_AUDIO_STORE_APPROVED=1` gate, plus the previous production/legal/region gates.
- PUT leases reserve a specific owner/audio/chunk/immutable SHA-256 claim, then return a 45-second SigV4 URL. GET leases are issued only for chunks that the server has independently verified; a separate HEAD check must match exact Content-Length and SHA-256 checksum before marking verified. A complete manifest requires all declared chunks to match verified rows. No server receives voice plaintext or the unencrypted folio.
- `db/migrations/my-grass-cloud-audio-parts.sql` reserves **40MiB encrypted audio per owner and 512MiB globally**. Reservations count even while pending, with no silent eviction. A separate atomic monthly signed-operation counter caps the number of *new* authorizations at 100,000. The migration has **not been applied** to any live database.
- This is an **integration skeleton**. A signed PUT link may be reused until expiry; billing and abuse cannot be completely controlled by database counters alone. Actual R2 checksum/length behavior and CORS must be tested in an approved storage region. Cloudflare R2 budget alerts are informational; they do not hard-stop charges. No bucket was provisioned and no secret was created or retrieved.
- A client adapter now stores the audio manifest as an AES-GCM-encrypted `manifest` record, but real external storage, mobile-browser behavior and reliability remain unverified.
- URLs and responses containing them must not be logged or sent to analytics; no data should leave the user device until legal and region reviews are complete.

## Phase 1.3 implemented: signed-lease client bridge (still offline/synthetic)
- `my-grass-cloud-r2-remote-v1.js` now ties the resumable voice coordinator to the verified resident's gated API. It requests single-chunk upload/download leases, sends only AES-GCM ciphertext directly to the S3-compatible private endpoint, verifies the server's HEAD acknowledgement, then seals the voice manifest as an **AES-GCM encrypted `manifest` record** in the existing cloud text-record API.
- A second device can retrieve this encrypted manifest, decrypt it locally using its independently unlocked vault, then download encrypted chunks through short-lived owner-scoped GET leases. All decrypted audio is SHA-256 verified before `saveIfAbsent` can persist it to the device.
- R2 URL host allowlisting is strict, cross-origin requests do not include resident cookies, Referrer-Policy is no-referrer, and the adapter validates session identity before and after every transfer.
- The automated end-to-end test uses an **in-memory fake R2 implementation and synthetic random audio**, simulating Mac upload and mobile download, a mid-transfer outage, wrong-account/logout protection and byte-for-byte original recovery. No real R2 account was used.
- The release still requires a **real-browser IndexedDB journal**, mapping existing production multi-part original audio IDs to cloud UUIDs, integration into the live My Grass UI, and actual approved-region R2 CORS/HEAD/checksum tests. The server's HEAD checksum-mode compatibility must be validated against the selected provider before user data may be enabled.


## Phase 1.4 implemented: legacy IDs and non-destructive local staging
- `my-grass-cloud-legacy-bridge-v1.js`: derives a stable RFC-9562 UUIDv8 for each historic `pasture-resident-<uuid>:<draft-id>:<recording-id>` voice ID and for individual archive entries, reflections, graph and current draft. Each derivation binds the verified resident, object category and exact legacy ID. It does **not rename, delete or convert the original voice master**.
- The bridge splits the export v2 archive into bounded, owner-scoped encryption-ready records and creates an encrypted-ready private directory carrying the legacy-to-cloud audio mapping. It rejects missing/foreign voice IDs, duplicate entries, incomplete audio manifests, oversized records and quota overruns without partially staging.
- On a fresh device, the bridge reconstructs the full legacy notebook from decrypted cloud records alone; it does not depend on a plan from the first device. Every record ID and audio mapping is re-derived and checked. Licensed ESV passage bodies are stripped from the cloud-bound snapshot, without mutating the original local notebook.
- `my-grass-cloud-idb-v1.js` includes an atomic `stageLegacyImport` method: it accepts the entire snapshot or nothing, permits identical retries, refuses overwriting previously staged divergent content or any already-synchronized record, and leaves old notebook storage untouched.
- The **workstation Preview branch** `feat/my-grass-cuv-shen-bible-v1` loads the bridge and IndexedDB module, offers the manual **整理云同步档案** action, verifies the current authenticated resident and presence of **every** private legacy master, then locally stages and round-trips all notes. Its result explicitly states that no cloud upload took place. The existing encrypted file-restore flow now uses IndexedDB `add()` instead of overwrite-capable `put()` for original voice.
- No automatic cloud sync, real-user upload, object-store activation or production release occurs as a result of these migrations. An actual browser/device test and integration of secure remote download with the legacy audio store are still required.

## Phase 1.5 implemented: restore originals into the real legacy audio library
- New \`my-grass-cloud-legacy-restore-v1.js\` fetches the AES-GCM-authenticated private cloud directory, rechecks every deterministic record ID and voice-to-cloud UUID mapping, and validates completed verse-by-verse journeys using the actual MyGrassCore normalizer. Old recordings without an authenticated journey are restored without fabricating a time axis.
- All original-voice ciphertext is downloaded, decrypted and checked against SHA-256 and expected legacy size/media metadata **before any local writes**. Logout/account changes or a corrupt chunk abort the process.
- New \`my-grass-cloud-legacy-store-v1.js\` upgrades the legacy \`budao.my-grass.v1.audio\` IndexedDB schema from v1 to v2 **without deleting previous recordings**. It writes all verified original audio and a durable \`cloudRestoreJournal\` in one IndexedDB transaction. Existing recordings are inserted using \`add()\`, never overwrite-capable \`put()\`; any collision aborts the entire transaction.
- The recovery journal retains the full private notebook until four resident-scoped text fields are successfully restored. After interruption, the owner can revalidate all staged original voice bytes and resume; unrelated local content is never automatically overwritten. If text storage fails, the journal and originals remain for safe retries rather than being deleted.
- Actual original-voice workstation Preview branch \`feat/my-grass-cuv-shen-bible-v1\` now loads all recovery modules and offers an **explicitly clicked 云端恢复** action with a masked recovery-phrase dialog. It checks cloud availability before asking for a passphrase, refuses non-empty or foreign accounts, and re-emits the restored verse timeline.
- This is an **executable, gated integration in Preview**. Vercel Preview's cloud API is still disabled. Automated tests use synthetic encrypted records, random fake audio and mock IndexedDB. A READY build is **not** equivalent to a real R2 upload or cross-device hardware acceptance.

## What is NOT completed
1. The server does **not** yet have approved private object storage for audio. An encrypted audio upload/resume/download coordinator now exists with synthetic tests, but **provider credentials, real R2 verification, garbage collection, compatible browser uploads and live cross-device restoration remain untested/unconnected**.
2. The standalone transactional IndexedDB adapter now exists and is tested with simulated browsers, but the live My Grass folio is **not yet integrated** with it or the new `my-grass-cloud-sync-v1.js` coordinator. The production pasture remains locked as before.
3. No automatic scheduled synchronization, offline background queue or account-based encryption-key recovery is active.
4. No new data was stored or migrated in production Neon, and no real resident voice or devotional content was uploaded.
5. No free-plan / zero-billing guarantee can exist without defining account-wide storage caps, hard stop on budget exhaustion and confirmed provider terms.
6. Cloud syncing records related to religious belief and human voice may constitute sensitive data processing; the operator, data-region, applicable approvals, notices and consent must be reviewed before enabling any real-user service.

## Kill switches (all required before *any* cloud API access)
- `VERCEL_ENV=production`
- `MY_GRASS_CLOUD_ENABLED=1`
- `MY_GRASS_CLOUD_REGION_APPROVED=1`
- `MY_GRASS_CLOUD_LEGAL_REVIEWED=1`

Default is disabled, including on Vercel Preview. None of these environment flags should be set merely to pass a build. Production schema migration requires a separately approved rollout, after isolated test DB validation.

## Next development milestones
- Approved compliant encrypted object-store provider, storage location, and zero-bill quota enforcement.
- Signed authenticated **per-chunk** PUT/GET, short TTL, narrow object scope and checksum verification; resumable, idempotent upload with upload state stored in browser and rollback.
- Browser-side audio manifest atomically linked to recorded verses and original byte-for-byte integrity proof; never transcode the saved master.
- Connect the transactional IndexedDB adapter to the real folio, resolve legacy audio ID versus cloud UUID mapping, verify offline migration, account switches and conflict recovery using test content.
- Formal cross-device tests on Mac Safari/Chrome, iOS Safari and Android Chrome (synthetic audio only).
- Before promoting: independently review PR, run all legacy tests and security checks, confirm existing pasture/flock/hymns/tent/media and account flows, and preserve rollback path.
- Subscription is only a possible later feature; it requires independent privacy/communications authorization and legal assessment of any paid operation.

## Operational truth
- Success in Preview proves **tests and compilation**, not working production sync.
- Even when the text record coordinator reports completion, it returns `originalVoiceSynced:false` and must **never display overall “已同步”** while original audio is not safely stored and verified.
