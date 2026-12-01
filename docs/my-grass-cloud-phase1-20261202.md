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

## What is NOT completed
1. The server does **not** yet have approved private object storage for audio. An encrypted audio upload/resume/download coordinator now exists with synthetic tests, but **real object-store endpoints, authorization, checksums, garbage collection and live cross-device restoration remain unconnected**.
2. The live My Grass folio is not yet integrated with the new `my-grass-cloud-sync-v1.js` coordinator or an atomic IndexedDB adapter. The production pasture remains locked as before.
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
- Live My Grass IndexedDB adapter with transactional conflict handling and data migration tests.
- Formal cross-device tests on Mac Safari/Chrome, iOS Safari and Android Chrome (synthetic audio only).
- Before promoting: independently review PR, run all legacy tests and security checks, confirm existing pasture/flock/hymns/tent/media and account flows, and preserve rollback path.
- Subscription is only a possible later feature; it requires independent privacy/communications authorization and legal assessment of any paid operation.

## Operational truth
- Success in Preview proves **tests and compilation**, not working production sync.
- Even when the text record coordinator reports completion, it returns `originalVoiceSynced:false` and must **never display overall “已同步”** while original audio is not safely stored and verified.
