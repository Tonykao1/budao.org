# 牧场管家 PS-01 / PS-02
- Read-only directory and aggregate counts; card counts use pasture_cards, not legacy activation timestamps. No prayer, reading, reflection, device metadata or precise location.
- Existing Tony steward cookie only. Full email requires same-origin POST, password reauthentication, rate limit, single-record access and successful audit insert. No bulk export or mailing. Registration is not consent.
- Production only, off by default: PASTURE_STEWARD_ENABLED=1 enables directory; PASTURE_STEWARD_REVEAL_ENABLED=1 enables individual reveal. Never attach production DB to a preview or enable access in previews.
- Before enablement: verify production database binding; review and apply db/migrations/pasture-steward-audit.sql on isolated test DB then production with authorization; run node --test test/pasture-steward.test.js; verify non-steward/expired session, XSS/no-store, bad password, audit failure, disabled flags, real synthetic registration and card ledger, mobile layout. No real email decryption during testing.
- PS-02 bulk export is intentionally postponed until consent and scoped export controls are designed. Audit retention and access review remain release gates.

## PS-03: consent
- Resident communication preferences are separate from account registration. No existing user is opted in by migration. Explicit subscribe/unsubscribe only; preference and event are atomically committed, keyed solely by authenticated active resident ID.
- Apply db/migrations/pasture-mail-consent.sql on synthetic database first. Production-only PASTURE_MAIL_CONSENT_ENABLED=1, off by default. No sending or export yet. A future sender must recheck current consent immediately before each send and supply a direct unsubscribe mechanism; retention and deletion procedures require review before launch.
- Verify logged-out/expired and wrong-user requests, opt-in and withdrawal, atomic rollback, old consent version rejection, mobile entry placement, and no changes to pasture core artwork. The release gate now pins the existing 20261128praise41 cache version instead of the stale October tag.

## PS-02/05: persistent reauthentication and audit
- Apply pasture-steward-limits.sql before enabling email reveal. Atomic database reservation, five attempts per 15-minute window per authenticated steward (across instances and IPs), fail closed if database unavailable. This is additional to the existing in-memory IP rate limit. Successful attempts also consume quota. No password or IP stored.
- Steward-only audit view exposes timestamp, action, operator ID, opaque resident ID and purpose; no plaintext email. Subscriber view lists masked emails with current explicit consent and active status only. No bulk export.
- Temporary PostgreSQL transaction verified attempts 1–5 accepted, 6 rejected, and expired window reset to 1. No production DB migration applied. Remaining release gates: parallel request test, retention policy, production DB binding, browser and authenticated synthetic-data integration.
