# MY GRASS CLOUD — live isolated Neon API acceptance (2026-12-02)

**Test scope: genuine isolated Neon SQL over HTTPS; production application HTTP handler executed by a local Node test harness with injected synthetic session/card dependencies. This is NOT a publicly enabled cloud API nor R2 object-storage validation.**

## Environment and mandatory gate
- Separate Neon Free project `shy-dust-03728494`; database `mygrass_qa` on synthetic-only branch `br-damp-fog-bifsod1q`, Singapore `aws-ap-southeast-1`.
- Guard table `my_grass_qa_isolation_guard` with exact marker `BUDAO_MYGRASS_QA_SYNTHETIC_ONLY_20261202` must be confirmed **before any QA test writes**.
- Restricted Preview-branch-only Vercel encrypted variable: `MY_GRASS_QA_DATABASE_URL`; independent Preview-branch-only `MY_GRASS_QA_REQUIRED=1`. Do not print the connection string, forward it to a browser, or copy it to production.
- `test/my-grass-cloud-live-neon-qa.test.js` now has an additional fail-closed test: if live QA is required but the connection string is missing, the build fails instead of silently skipping integration verification. The live test itself also verifies the database name, Neon host, guard table, marker, and that the build is not production.

## Actual results
The production cloud HTTP handler with the actual parameterized SQL store executed in Node against the isolated real PostgreSQL 18 database, with synthetic `pasture_users` rows, synthetic activated-card session verification, and locally created AES-GCM ciphertext:
1. Uninitialized vault returns no record; unauthenticated requests return HTTP 401.
2. Cross-origin POST is rejected with HTTP 403.
3. Valid owner-bound vault initialized with HTTP 201; duplicate returns 409.
4. Encrypted folio commit accepted; duplicate and stale revision both return 409.
5. Real Neon record retrieval and client-side decryption reconstruct synthetic notes, and HTTP response contains no plaintext.
6. List endpoint contains the synthetic owner's record.
7. Revoking card activation rejects access with 401.
8. Tombstone transition succeeds and its ciphertext is erased; stale resurrection remains rejected.
9. The owner’s database tombstone is verified using a real Neon SQL read.
10. Existing PGlite handler-suite additionally verifies audio lease/HEAD checksum, pagination, rate limits and owner separation using fake R2 and fake session/card stores. These are **not** yet real object-store acceptance.

Vercel Preview deployment compiled with the QA-only secret during its build. The live isolated Neon test reported **2/2 passed, 0 failed**, including the mandatory-gate test; full build status must be confirmed separately.

## Security and deployment boundary
- All Vercel production feature gates remain unset/disabled. No real user token, account, voice blob, private Scripture journal, R2 credential, or production DB connection was used for live QA.
- The synthetic QA database may retain small fake rows for auditing; do not use it as a production datastore.
- This database/API result **does not** authorize promoting PR #173: real approved object storage, CORS, content checksum, free-tier budget and legally compliant region/provider still block release. Mac/iOS/Android private voice cross-device testing also remains outstanding.
