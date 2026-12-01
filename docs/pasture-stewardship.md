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

## PS-04: pasture letters (welcome foundation)
- Migration order: pasture-steward-audit.sql, pasture-mail-consent.sql, pasture-steward-limits.sql, pasture-letter-outbox.sql. The consent event ID column is required before enabling the consent endpoint in this release. No backfill or preexisting residents automatically enrolled.
- Welcome letter only queues after fresh explicit opt-in, not registration. PASTURE_WELCOME_QUEUE_ENABLED defaults off. A failed queue insertion does not reverse valid consent; no automatic backfill. One welcome record per resident. No raw email or raw unsubscribe token stored in the outbox.
- Delivery state machine has no production adapter, API, or cron. All feature flags default off. Current consent generation and active status are checked at claim and immediately before handoff. Unconfirmed handoff is never automatically retried; CLAIMED and UNCERTAIN require manual reconciliation. Consent can change after external handoff; a sent email cannot be recalled.
- PASTURE_LETTER_UNSUBSCRIBE_ENABLED is separate from sending so withdrawal can remain available when sending stops. Direct unsubscribe links use a random opaque token in the URL fragment, hashed in the database; GET is non-mutating and an explicit confirmation POST is required. An old link cannot revoke a renewed consent; the current preference page remains available.
- Synthetic PostgreSQL transaction: fresh opt-in, queue uniqueness, claim uniqueness, eligibility, token unsubscribe, eligibility removed, re-opt-in, stale link rejected, three consent events and one job. No real recipient or production data used.
- Release gates: synthetic delivery test and browser end-to-end, migration order, concurrency, email provider free-tier budget and idempotency behavior, review of final welcome copy, consent retention and operator reconciliation. No bulk export or real email delivery authorized by this branch.
- Tent entry reconciled with the latest main four-path layout; a small steward-only link appears after verified Tony login; server independently validates permission. Mobile browser layout remains to be verified.

## WELCOME-01: permanent editorial charter
- 欢迎信的唯一核心目的：问候每一位新老居民，引导其首次参与或继续参与步道，把线上相遇延伸为真实同行。
- 欢迎信不带任何宗教色彩：正文、标题、行动邀请及视觉表达均不使用宗教词汇、符号或宗教性劝导；此约束不因版本迭代而改变。
- 简短、温暖、有力、鲜明（Sharp），不做平台介绍，不以注册感谢或营销推销为中心。两个行动入口：「寻找下一条线路」（/test.html，步道、本周同行、日历与报名）与「体验一次步道」（/tongdao.html，同道流程引导）。第一封不直接招募带领人，不以附近没有活动为前提。长期标志性问候语「下一程，见。」；欢迎信01使用已确认定稿。
- 内容目标与投递授权分离：不以参与、注册或订阅作为归属条件；尊重自愿同行和随时退订。站内邀请与电子邮件授权分别管理。
- 2026-12-01 确认最终双入口文案；欢迎信不带宗教色彩，不意味着实际步道及同道流程没有读经、祷告。两个入口均使用已存在页面，不改变其内容及使命。

## Daily reporting: WELCOME-01
- Append 欢迎信01 to the existing BUDAO Daily report (08:00 UTC+8), no new cron or separate email. Report accepted within the report window, cumulative accepted, current queued/claimed/uncertain/cancelled counts, and up to 100 masked accepted recipient addresses with timestamps. Never claim inbox delivery without provider delivery events. Missing ledger = not connected, query failure = unavailable, not zero.
- No plaintext address in email or durable digest snapshot; full address remains available only through the existing single-record audited, reauthenticated steward access. Recipient address in digest is the current stored mask; do not treat it as immutable provider receipt. Provider delivery/bounce event integration remains a release gate.

## PS-06: staged production acceptance
- Production readiness probe uses an expected SHA-256 fingerprint of Neon project, branch, and database, configured in Vercel production only. It returns booleans, never credentials, identifiers, or resident data. Verify binding before applying migrations; disable the probe by removing its fingerprint after acceptance if the batch is not used. The same fingerprint is required for production batch and receipt reconciliation.
- Welcome sending is wired to existing protected daily cron after the ordinary report. It requires active consent, valid production database binding, all feature switches, and explicit confirmation of the actual provider plan/quota. No new paid services or cron. Default off. Two sends per invocation, atomic five-attempt cap per UTC day; cap does not guarantee shared provider quota, which also covers verification and daily report. Do not enable until actual free plan and remaining shared usage are confirmed.
- Provider acceptance requires a real Resend ID saved atomically with SENT. Poll up to three accepted receipts per invocation, only transport state; no open/click engagement tracking. Uncertain sends never automatically retried. Daily report distinguishes provider acceptance from receiving server delivery. Existing digest remains independent. No production data or real emails used for tests.
- Migration remains additive and ordered; complete provider fields and daily budget are included in the outbox migration. Production enablement requires binding match, schema verification, authenticated browser acceptance and validated free quota. No historical registration implies consent. Language preference and localized final copy remain separate release work.

## PS-06: Welcome localization and steward ledger
- Six locale drafts (zh-Hans, zh-Hant, en, ja, es, ko); zh-Hans retains approved exact wording. Two fixed verified destinations, no assumption of translated target pages. Localized opt-in notice and explicit token withdrawal screens. Language is explicitly chosen or defaults to zh-Hans; never inferred from address, IP, country or browser. Stored separately from consent. Changing language cannot subscribe or create another welcome. At claim, freeze locale on the single welcome row. New locale drafts require editorial review before delivery activation.
- Migration pasture-mail-locales.sql is additive: locale preference table and nullable delivery_locale on outbox. Apply after production binding and isolated migration tests, before deploying code that references these columns. No backfill, no historical registration treated as consent.
- Withdrawal cancels queued, never-claimed jobs atomically. Renewed explicit opt-in may requeue a never-claimed welcome, but never a previously claimed or accepted one; duplicate consent does not create another job.
- Steward-only letters view paginates masked addresses, frozen language, queue/receipt status and times. No full email, export, or sending operation. Existing audited single-record email reveal remains independent.
- Isolated PostgreSQL verified opt-in, deduplication, withdrawal cancellation, renewed opt-in, locale snapshot at claim, and no requeue after claim. No real recipient or provider call. Actual free quota, operator browser acceptance, live consent/receipt and daily delivery remain release gates.
