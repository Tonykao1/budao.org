# MY GRASS CLOUD — Real PostgreSQL pre-release verification (2026-12-02)

**Status: DATABASE QA PASS; CLOUD STORAGE / REAL DEVICES / LEGAL APPROVAL STILL BLOCKED.**

## Isolation and origin

- New Neon Free organization project: `budao-mygrass-qa-synthetic-20261202` (`shy-dust-03728494`)
- Region: `aws-ap-southeast-1`, PostgreSQL 18.
- Isolated branch: `qa-synthetic` (`br-damp-fog-bifsod1q`), database: `mygrass_qa`.
- This is a **separate newly created project**, NOT a clone or snapshot of the BUDAO production project.
- It contains only synthetic UUIDs and fake encrypted envelopes/metadata. No real private user content, recordings, credentials, or authentication sessions were copied.
- Project quota configuration: 0.25 CU min/max; compute-time 3600s, active-time 14400s, written and transfer data 100 MB each, logical size 100 MB. Neon rejected a custom 60-second suspend timeout, so no custom suspend timeout was set. Remaining resource/billing limits depend on the Free organization plan and provider enforcement. This is **not** proof of zero external costs.

## Real PostgreSQL checks completed

1. Created a synthetic `pasture_users` table; ran both migration scripts `my-grass-cloud-phase1.sql` and `my-grass-cloud-audio-parts.sql` in a single transaction. All 12 resulting SQL statements applied successfully.
2. Confirmed 4 private cloud tables exist: `my_grass_cloud_vaults`, `my_grass_cloud_records`, `my_grass_cloud_audio_parts`, `my_grass_cloud_r2_ops`; 2 database quota triggers are installed.
3. Created two fake owner UUIDs and vaults. Inserting a fake record for owner A did not add any record to owner B's scoped query.
4. Inserted exactly 256 fake cloud records for one owner; the 257th was rejected with PostgreSQL SQLSTATE `23514` and error `my_grass_cloud_record_quota`. Existing 256 records were preserved.
5. Reserved exactly 40 MiB of synthetic metadata for one owner's encrypted audio; a further 17-byte part was rejected with SQLSTATE `23514` and `my_grass_audio_owner_quota`. Existing 20 metadata rows and the original 40 MiB reservation were preserved.
6. Seeded the monthly signed-operation counter at 99,999. One final reservation returned 100,000; the following reservation returned no row; the counter stayed at 100,000.
7. Reapplied **both original migrations** (all 12 statements) to the same QA database. They completed again. All 256 records, 20 audio parts, the operations counter and both quota triggers remained intact.
8. Exercised revision compare-and-swap and owner isolation on the real QA database: an obsolete revision returned no updated rows; the wrong owner returned no updated rows; the current revision updated from 1→2; a tombstone updated to revision 3; a later stale update and attempted re-insert both returned no rows. Existing tombstone protection remained intact.

## Separate build and static checks

- The automated PGlite synthetic tests now include migration idempotence, schema preservation, bad ciphertext/orphan rejection, transaction rollback, and fail-closed legal/region/Preview environment gates.
- Latest cloud build SHA `19d60e9cbdb4ea01876de6afcafdcd76e3a98653` passed these checks; later QA documentation may advance this commit.
- The Preview server environment does not have approved cloud/R2 release flags configured. The global guard also blocks all `VERCEL_ENV !== production` cases.
- **No production Neon database migration, Vercel production change, GitHub PR merge or object-store activation was performed.**

## Release blockers — stop criteria

- No approved real private R2/S3-compatible object store, credentials, CORS/HEAD/checksum verification or verified regional/legal operator.
- No real Mac Safari/Chrome, iOS Safari and Android Chrome microphone + encrypted cross-device restore acceptance.
- No independently proved total no-charge bound: a signed URL can be reused until expiry, quotas cannot cap every provider-billed read/egress operation.
- Existing cloud code is held on Draft PR #173, while the actual workstation Preview integration remains on a separate legacy branch; pre-merge reconciliation is required.
- The authenticated cloud API still needs a complete end-to-end evaluation against this QA database, without allowing a production session cookie or real user account.
- Because of privacy and regulatory risks, **do not enable the feature for real residents or promote to production yet.**

## Next verification target

Use synthetic credentials/accounts and test the authenticated handler against this isolated Neon QA database. Keep the real service gates disabled until compliance, storage region and no-charge controls are independently accepted.
