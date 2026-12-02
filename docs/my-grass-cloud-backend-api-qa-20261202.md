# MY GRASS CLOUD — Backend API integration acceptance (2026-12-02)

## Result and boundaries

- The actual `api/_security/my-grass-cloud-handler.js` and `api/_security/my-grass-cloud-audio-handler.js` are tested together with the **actual SQL store methods** `my-grass-cloud-store.js` and `my-grass-cloud-audio-store.js`.
- The integration run uses **synthetic PGlite PostgreSQL**, initialized from the *same* two version-controlled SQL migrations used in the independent Neon project. The SQL templates and handlers are production source; the database connection itself is test-injected, without production credentials.
- Cookie parser, token HMAC, and activated step-card entitlement logic execute as production code with synthetic session/card store responses. The HTTP tests cover absent/revoked cookie, inactive card, HTTP-origin and foreign-origin CSRF, invalid request payload and rate limiting. No real cookie or activation card is used.
- **Independent real Neon QA remains separate**: `shy-dust-03728494`, `br-damp-fog-bifsod1q`, `mygrass_qa`, newly created without cloning production users. Real PostgreSQL constraints, idempotent migrations, 256-record cap, 40MiB per-owner audio reservation, 100,000 monthly lease operations, owner isolation, CAS and tombstones were verified there in the preceding milestone.
- The production Vercel service still lacks any `MY_GRASS_*` / `R2_*` approval environment variables; production app and database were **not changed**.

## Test coverage — required prior to every Preview build

`test/my-grass-cloud-server-sql-e2e.test.js`:
1. HTTP status and owner-scoped vault create, duplicate vault rejection and ciphertext-only AES-GCM folio round-trip.
2. Optimistic concurrency: insert revision 1, conflicting insert/stale update rejected, revision 2 accepted, tombstone revision 3, resurrection rejected.
3. Cookie + synthetic session HMAC + activated card auth, unauthenticated and revoked users, foreign user requests, same-host HTTP and cross-origin POST rejection, rate limiting and invalid payloads.
4. Server SQL pagination over 102 synthetic encrypted envelopes: first page 100, cursor continuation 2, other user sees zero.
5. Actual audio handler + actual SQL store: owner-scoped upload lease, reservation idempotency, conflicting ciphertext claim, fail-closed unverified download, fake signed HEAD checksum rejection then acceptance, verified GET lease and manifest commit.
6. Monthly operation quota at 100,000: no new authorization or audio metadata row when exhausted.

Separate migrations, guards, restored legacy original bytes and synthetic object signing remain covered by existing test files.

## Pre-release blockers

**Backend SQL + handler tests are necessary but not sufficient.** Still open:
- No live Vercel Preview API end-to-end against the isolated **real Neon** project with synthetic authenticated accounts. The guarded public endpoint stays disabled by design; no QA-only production credential or public bypass has been introduced.
- No approved R2 object store, credentials, CORS/HEAD/SHA-256 checksum hardware behavior, global verified zero-charge billing controls, or retention and expiry garbage-collection workflow.
- No Mac + iOS Safari + Android Chrome *real-device* recovery proof of an unchanged original voice with verse timeline.
- No legal/data-region approval, suitable local responsible entity, independently reviewed consent and retention, or verified production rollback/release gate.
- The cloud Draft PR #173 and actual workstation Preview branch are not merged to `main`. Do not promote them merely because the CI build passes.

## Next engineering checkpoint

A manually triggered **private test runner** in a fully isolated, cost-approved environment with synthetic session/card identity, an explicit QA-only Neon connection, authenticated HTTP requests and a fake object-storage backend. Only after its result should real private object-store testing be considered. Do not expose a bypass route or use any real resident recordings.
