const { getDb } = require("../../db/client");
const { getAuthorizedPrayerLeader } = require("./prayer-auth");
const { requireJsonPost, sendJson } = require("./http");
const { performAuditedPrayerAction, getClaimedPrayerContact, recordPrayerAudit } = require("./prayer-admin-store");
const { decryptPrayerPayload } = require("./prayer-crypto");
const ACTIONS = new Set(["CLAIM", "COMPLETE", "CONTACT"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createPrayerActionHandler(dependencies = {}) {
  const applyAction = dependencies.applyAction || ((user, id, action) => performAuditedPrayerAction(getDb(), user, id, action));
  const auditAction = dependencies.auditAction;
  const dataKey = dependencies.dataKey === undefined ? process.env.BUDAO_PRAYER_DATA_KEY : dependencies.dataKey;
  const fetchContact = dependencies.fetchContact || ((user, prayerId) => getClaimedPrayerContact(getDb(), user, prayerId));
  const auditContact = dependencies.auditContact || ((user, prayerId) => recordPrayerAudit(getDb(), user, [prayerId], "CONTACT_VIEW"));
  return async function prayerActionHandler(request, response) {
    const user = await getAuthorizedPrayerLeader(request);
    if (!user) return sendJson(response, 401, { ok: false, reason: "authentication_required" });
    const parsed = requireJsonPost(request, 2048);
    if (parsed.error) return sendJson(response, parsed.status, { ok: false, reason: parsed.error });
    const prayerId = String(parsed.body.prayerId || "");
    const action = String(parsed.body.action || "").toUpperCase();
    if (!UUID.test(prayerId) || !ACTIONS.has(action)) return sendJson(response, 400, { ok: false, reason: "invalid_request" });
    try {
      if (action === "CONTACT") {
        const row = await fetchContact(user, prayerId);
        if (!row) return sendJson(response, 409, { ok: false, reason: "prayer_unavailable" });
        const contact = decryptPrayerPayload({
          ciphertext: row.contactCiphertext, nonce: row.contactNonce, tag: row.contactTag
        }, dataKey).contact;
        await auditContact(user, prayerId);
        return sendJson(response, 200, { ok: true, contact });
      }
      const result = await applyAction(user, prayerId, action);
      if (!result.changed) return sendJson(response, 409, { ok: false, reason: "prayer_unavailable" });
      if (auditAction) await auditAction(user, prayerId, action);
      return sendJson(response, 200, { ok: true });
    } catch (error) { return sendJson(response, 503, { ok: false, reason: "prayer_service_unavailable" }); }
  };
}
const handler = createPrayerActionHandler();
handler.createPrayerActionHandler = createPrayerActionHandler;
module.exports = handler;
