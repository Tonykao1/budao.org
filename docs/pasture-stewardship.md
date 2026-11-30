# 牧场管家 PS-01 / PS-02
- Read-only directory and aggregate counts; card counts use pasture_cards, not legacy activation timestamps. No prayer, reading, reflection, device metadata or precise location.
- Existing Tony steward cookie only. Full email requires same-origin POST, password reauthentication, rate limit, single-record access and successful audit insert. No bulk export or mailing. Registration is not consent.
- Production only, off by default: PASTURE_STEWARD_ENABLED=1 enables directory; PASTURE_STEWARD_REVEAL_ENABLED=1 enables individual reveal. Never attach production DB to a preview or enable access in previews.
- Before enablement: verify production database binding; review and apply db/migrations/pasture-steward-audit.sql on isolated test DB then production with authorization; run node --test test/pasture-steward.test.js; verify non-steward/expired session, XSS/no-store, bad password, audit failure, disabled flags, real synthetic registration and card ledger, mobile layout. No real email decryption during testing.
- PS-02 bulk export is intentionally postponed until consent and scoped export controls are designed. Audit retention and access review remain release gates.
