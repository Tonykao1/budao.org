# Media ingestion P0

## Goal
A reviewed media batch must move from a supported attachment source to private media storage without a site rebuild. Publication must be separately verified through the public feed and every display image. Existing archives and their order remain unchanged.

## Current baseline (2026-11-30)
- Main includes the merged tent media foundation, browser batch selection, optional captions, whole-album moderation and database-backed publication.
- Attachment retrieval and GitHub/Vercel binary upload are separate execution environments. A usable raw-byte transfer interface between them has not been demonstrated. An opaque rendered image handle is not a binary payload. Do not base64-encode a handle, publish private originals to Git, make a public storage link, or pass privileged credentials to resolve this.
- Do not confuse browser batch upload with automatic attachment ingestion. No automatic transfer claim until a real end-to-end test passes.

## Acceptance gates
| Gate | Requirements |
| --- | --- |
| MI-01 | Demonstrate supported raw-file transfer, using an authorized scoped identity and private destination; verify byte hash and revoke temporary access. No third-party transfer or paid services without authorization. |
| MI-02 | Batch manifest with ordered file identity/hash, per-file progress, deduplication, safe retry after uncertain response, revision conflict recovery; no silent omissions. |
| MI-03 | Explicit reviewed captions preserved; blank captions optional; no fabricated visual identification. |
| MI-04 | Existing server decode, re-encode, metadata removal, watermark, quota checks. Test portrait and landscape images. |
| MI-05 | Existing owner/steward authorization, explicit consent, batch review, atomic publish, public feed and homepage linkage. No draft exposure. |
| MI-06 | Anonymous no-cache fetch of exact album manifest; verify every approved display image status, type and container length. Surface failure distinctly from publish state; allow read-only recheck instead of republishing. Browser render and homepage linkage remain separate integration tests. |

## First increment
MI-06 client verification module and tests: public feed and all WebP files, bounded concurrency, 15-second timeout per request, no cookies, exact ordered manifest, wrong type and incomplete RIFF rejection. After the database publish succeeds, a failed verification reports the separate state and allows rechecking. No production migration, credential changes, paid dependency, or changes to the existing archive.

## Release gates
Run node --test test/tent-media-verify.test.js and existing media tests; verify actual staging database with synthetic images; inspect preview and anonymous public feed; separately prove MI-01 real attachment transport before declaring P0 complete. No production release before validated tests. Real images must not be used in CI without authorization; use synthetic fixtures.

## Second increment (MI-02)
Owner-only private receipt by album and transport SHA-256; no public hash or original bytes. The browser checks the receipt after network/5xx/conflict or duplicate responses, verifies caption compatibility, retries the identical revision and payload at most once after a negative receipt, and stops on other changes or unknown state. Failed batches retain the selected files and descriptions in the current page; user can retry or explicitly discard the pending selection while keeping saved photos. This is photo-level recovery within the same page, not chunk-level or cross-session resume. No DB migration. Unit and receipt authorization tests included; staging browser tests and MI-01 still required.

## Third increment (MI-02 / MI-03)
Retry holds the exact pending upload payload in memory and advances an ordered cursor only after acknowledgement/recovery. Other mutations and history refresh must not discard a pending batch. Owner may edit alt text and public caption in draft state with existing revision and audit checks; no image rewrite, no change after submission or publication. Existing automatic fallback remains factual orientation/tone only; no visual recognition model is added.

MI-01 remains blocked: the attachment runtime has no network DNS access to the site or GitHub and the available media connectors do not expose a demonstrated direct raw attachment transfer. A supported attachment-to-private-ingress connector is necessary; do not turn a private image into a public staging object or bypass authorization. A future test must use synthetic fixtures before authorized real images.

## Fourth increment (five-photo integrated fixture)
Synthetic five-image album (mixed JPEG/PNG/WebP, portrait and landscape 1152×2048 / 2048×1152) exercises the real handler, hash receipt, one lost response after commit, image re-encoding, private/public isolation, exact ordered captions, whole-album moderation, anonymous verifier and withdrawal. Both master and display must preserve dimensions, have no EXIF/XMP/ICC, and differ after watermarking. Fixture uses an isolated PGlite database only, no actual user images. This is an API integration test, not proof of browser rendering or actual ChatGPT attachment transfer.

Production read-only check: canonical www public feed responds HTTP 200. Attachment environment DNS re-test failed for both budao.org and api.github.com; no unsupported public staging or credential workarounds were attempted. MI-01 remains an external attachment transport capability gate.

## Fifth increment: MI-01 attachment transport capability proof
2026-11-30: A non-personal synthetic 96×64 JPEG was generated in the attachment runtime. The connected Google Drive upload accepted the actual sandbox file reference; the authorized raw download returned 1386 bytes. Local comparison of the returned file against the source yielded identical bytes and SHA-256 e890e13b26fe8458d7c88c50f63f6330fb4142f0bbf2f5ff687386209137f2c2. The test item was moved to Drive Trash; no real event photographs were transferred. This is a demonstrated attachment-to-connector transport, not yet a complete private media ingestion flow. The file is recoverable in Trash; no permanent erasure claim.

Next gate: explicitly approve a private temporary Drive relay for sanitized real images before any such transfer; do not create public sharing links or upload private originals. Connect the recovered bytes to the authorized draft ingestion path, validate hashes and metadata, preserve ordering and captions, review and verify through the public feed. Confirm storage/access constraints before using the relay with real images. No production secrets or changes were made.

Fourth increment CI: Tent media acceptance and Vercel preview status both success for 2193360. Five-image fixture passes in the CI test environment; browser/staging and real attachment-to-private-media acceptance remain separate.

## Sixth increment: authorized private relay inbox
The owner explicitly approved the private Drive relay and the five sanitized 260523 photos were transferred and read back with all SHA-256 digests matching; owner-only permissions confirmed. No public share links. Keep the Drive copies until successful import and publication verification; then trash only the exact relay files/folder. No raw real image or private Drive IDs in this public repository.

The new additive migration 20261130_tent_media_relay.sql introduces private batches and ordered SHA-256-checked payloads (1–8 photos, max 2 MiB each, expiry 7 days). It has not been applied to production. A server-side steward-only listing exposes counts and album metadata, never payloads. The existing authenticated same-origin POST handler accepts import_relay with explicit consent. A single transaction locks the batch, reuses the ordinary media creation/upload rules and image pipeline, records actual account ownership and audit entries, creates an unapproved draft, marks the claim and removes the redundant inbox payloads. Failed or partial batches roll back, repeated successful claims return the same album. No automatic publication and no forged session identity. The browser shows the private inbox only for stewards. The migration must be reviewed in isolated preview; no production migration or real batch staging before acceptance. External connector staging role and authorization, database exposure/grants, timeout, browser rendering, real import and public verification remain release gates. Seven-day expiry blocks claims but does not by itself physically purge unclaimed rows; define operational retention cleanup before rollout.

## Seventh increment: isolated PostgreSQL rollout and preview binding
The sixth increment at e38f236 passed Tent media acceptance and Vercel build. On the existing dedicated preview media database, applied the relay schema and explicit grants from 20261130_tent_media_relay_grants.sql. The application role inherited broad default grants on new tables; revoked those and verified SELECT=true, INSERT=false, claim-column UPDATE=true, title UPDATE=false, item DELETE=true, item UPDATE=false. No production DB writes. Moved only the existing preview-only database environment binding from the merged PR164 branch to active PR166 branch (no credential read or production changes); old PR164 branch will not inherit that variable for future new deployments. A deliberately mismatched synthetic transport payload was rejected by the SHA-256 check and the complete batch transaction rolled back (zero batch rows). Then staged a valid 64×96 synthetic PNG with 79 bytes and matching SHA-256 in the isolated database (one batch, one item, expiry 1 day). No real event images entered preview. Browser claim with actual steward session and staging cleanup policy remain outstanding; production must not be enabled before the appropriate release review.

## Eighth increment: preview access and retention controls
79f66ff passed CI and Vercel. Hosted preview public feed returned 200 and zero albums; unauthenticated relay fetch returned 401 from the protected fetch path (not independent proof of app-level authorization, which is covered in handler tests). Isolated DB query as tent_media_app returned the staged synthetic batch and matching hash. Added a steward-only, same-origin, explicit-confirmation cleanup action for expired unclaimed relay payloads; locks candidate batches before removing only those payloads, retains batch metadata, does not touch published media or Drive. Includes count, confirmation UI and tests; cleanup has not been executed against real databases. Browser acceptance still needs an actual steward login; do not retrieve passwords, session signing keys, or manufacture a production identity. Keep the real Drive batch private pending acceptance.
