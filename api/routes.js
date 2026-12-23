const owner = process.env.GITHUB_OWNER || "Tonykao1";
const repo = process.env.GITHUB_REPO || "budao.org";
const branch = process.env.GITHUB_PUBLISH_BRANCH || process.env.GITHUB_BRANCH ||
  (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF) || "main";
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const routesPath = "routes.json";
const presentationSlots = ["IMS", "BACBC", "HD"];
const { getAuthenticatedPublisher, isSteward } = require("./_security/auth");
const { requireJsonPost, requireSameOrigin, sendJson: sendProtectedJson } = require("./_security/http");
const { clientIp, consume } = require("./_security/rate-limit");
const { readAltarState, writeAltarState, applySupervisionAction, routeSupervision } = require("./_altar/store");
const cancellation = require("../route-cancellation-core");
const { routeWriteBlockReason } = require("./_security/route-write-target");

module.exports = async function handler(request, response) {
  setCorsHeaders(response);

  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }

  if (request.method === "POST") {
    const scope = requestScope(request);
    if (scope === "mine") return handleLeaderStatusAction(request, response);
    return handleAltarAction(request, response);
  }

  if (request.method !== "GET") {
    sendJson(response, 405, { ok: false, reason: "method_not_allowed" });
    return;
  }

  try {
    const scope = requestScope(request);
    if (scope === "calendar-region") {
      const code = (request.headers || {})["x-vercel-ip-country"];
      response.setHeader("Cache-Control", "private, no-store");
      return sendJson(response, 200, { country: typeof code === "string" && /^[A-Z]{2}$/.test(code) ? code : null });
    }
    // Independent public GitHub reads run concurrently, without changing
    // private authorization paths or the result's supervision filtering.
    const publicSupervision = scope !== "mine" && scope !== "mine-all" && scope !== "altar"
      ? readAltarState().then((state) => state.routes || {}).catch(() => ({}))
      : null;
    const routes = await readRoutes();

    response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");

    if (scope === "calendar" || scope === "news") {
      const supervisionRoutes = await publicSupervision;
      return sendJson(response, 200, projectCalendarRoutes(routes, supervisionRoutes));
    }

    if (scope === "mine" || scope === "mine-all") {
      const publisher = await getAuthenticatedPublisher(request);
      if (!publisher) return sendJson(response, 401, { ok: false, reason: "unauthorized" });
      return sendJson(response, 200, privateRoutesForLeader(routes, publisher, scope === "mine-all"));
    }

    if (scope === "altar") {
      const publisher = await getAuthenticatedPublisher(request);
      if (!publisher) return sendProtectedJson(response, 401, { ok: false, reason: "unauthorized" });
      if (!isSteward(publisher)) return sendProtectedJson(response, 403, { ok: false, reason: "forbidden" });
      return handleAltarRead(response, routes);
    }

    const supervisionRoutes = await publicSupervision;
    sendJson(response, 200, projectPublicRoutes(routes, new Date(), supervisionRoutes));
  } catch (error) {
    response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    const scope = requestScope(request);
    if (scope === "mine" || scope === "mine-all" || scope === "altar") {
      return sendProtectedJson(response, 503, { ok: false, reason: "routes_unavailable" });
    }
    if (scope === "news") return sendJson(response, 503, { ok: false, reason: "routes_unavailable" });
    sendJson(response, 200, []);
  }
};

async function handleLeaderStatusAction(request, response) {
  const parsed = requireJsonPost(request);
  if (parsed.error) return sendProtectedJson(response, parsed.status, { ok: false, reason: parsed.error });
  if (!requireSameOrigin(request)) return sendProtectedJson(response, 403, { ok: false, reason: "forbidden" });

  const publisher = await getAuthenticatedPublisher(request);
  if (!publisher) return sendProtectedJson(response, 401, { ok: false, reason: "unauthorized" });
  const environmentError = routeWriteBlockReason(branch);
  if (environmentError) return sendProtectedJson(response, 403, { ok: false, reason: environmentError });
  if (!consume("route-status:" + publisher.id + ":" + clientIp(request), 12, 60_000)) {
    return sendProtectedJson(response, 429, { ok: false, reason: "rate_limited" });
  }
  if (!token) return sendProtectedJson(response, 503, { ok: false, reason: "publishing_unavailable" });

  const action = String(parsed.body && parsed.body.action || "").trim().toLowerCase();
  if (action !== "cancel" && action !== "restore") {
    return sendProtectedJson(response, 400, { ok: false, reason: "invalid_action" });
  }

  const routeId = String(parsed.body && parsed.body.routeId || "").trim();
  if (!routeId) return sendProtectedJson(response, 400, { ok: false, reason: "missing_route" });

  try {
    const current = await readRoutesFile();
    const routeIndex = current.routes.findIndex(function (route) {
      return (route.routeId || route.id) === routeId && belongsToPublisher(route, publisher);
    });
    if (routeIndex < 0) {
      return sendProtectedJson(response, 404, { ok: false, reason: "route_not_found" });
    }

    const route = current.routes[routeIndex];
    const actor = "leader:" + String(publisher.username || publisher.id || "").trim();
    const at = new Date().toISOString();
    const next = action === "cancel" ?
      cancellation.cancelRoute(route, {
        code: parsed.body.cancelCode,
        publicNote: parsed.body.publicNote,
        actor,
        at
      }) :
      cancellation.restoreRoute(route, { actor, at });

    next.updatedAt = at;
    const routes = current.routes.slice();
    routes[routeIndex] = next;
    const commit = await writeRoutesFile({
      content: JSON.stringify(routes, null, 2) + "\n",
      sha: current.sha,
      message: action === "cancel" ?
        "Cancel Route: " + (next.title || routeId) :
        "Restore Route: " + (next.title || routeId)
    });

    return sendProtectedJson(response, 200, {
      ok: true,
      route: next,
      branch,
      commit: commit.commit && commit.commit.sha ? commit.commit.sha : null
    });
  } catch (error) {
    return sendProtectedJson(response, error.status || 500, {
      ok: false,
      reason: error.reason || "network_failed"
    });
  }
}

async function handleAltarRead(response, routes) {
  let state = { routes: {}, audit: [] };
  let supervisionAvailable = true;
  try {
    state = await readAltarState();
  } catch (error) {
    supervisionAvailable = false;
  }
  const nowMs = Date.now();
  const combined = (Array.isArray(routes) ? routes : []).map(function (route) {
    const supervision = routeSupervision(state, route.routeId || route.id);
    const eventMs = eventTimeMs(route);
    return {
      ...route,
      supervision,
      phase: Number.isFinite(eventMs) && eventMs < nowMs ? "past" : "future"
    };
  });
  return sendProtectedJson(response, 200, { ok: true, supervisionAvailable, routes: combined });
}

async function handleAltarAction(request, response) {
  const scope = requestScope(request);
  if (scope !== "altar") return sendProtectedJson(response, 405, { ok: false, reason: "method_not_allowed" });

  const parsed = requireJsonPost(request);
  if (parsed.error) return sendProtectedJson(response, parsed.status, { ok: false, reason: parsed.error });
  if (!requireSameOrigin(request)) return sendProtectedJson(response, 403, { ok: false, reason: "forbidden" });

  const publisher = await getAuthenticatedPublisher(request);
  if (!publisher) return sendProtectedJson(response, 401, { ok: false, reason: "unauthorized" });
  if (!isSteward(publisher)) return sendProtectedJson(response, 403, { ok: false, reason: "forbidden" });
  const environmentError = routeWriteBlockReason(branch);
  if (environmentError) return sendProtectedJson(response, 403, { ok: false, reason: environmentError });
  if (!consume("altar:" + publisher.id + ":" + clientIp(request), 30, 60_000)) {
    return sendProtectedJson(response, 429, { ok: false, reason: "rate_limited" });
  }
  if (!token) return sendProtectedJson(response, 503, { ok: false, reason: "supervision_unavailable" });

  const routeId = String(parsed.body.routeId || "").trim();
  const action = String(parsed.body.action || "").trim();
  const reason = String(parsed.body.reason || "").trim().slice(0, 500);
  if (!routeId || !["needs_changes", "pause", "lock", "restore"].includes(action)) {
    return sendProtectedJson(response, 400, { ok: false, reason: "invalid_action" });
  }

  try {
    const routes = await readRoutes();
    if (!routes.some(function (route) { return (route.routeId || route.id) === routeId; })) {
      return sendProtectedJson(response, 404, { ok: false, reason: "route_not_found" });
    }
    const state = await readAltarState();
    const next = applySupervisionAction(state, {
      routeId,
      action,
      actor: publisher.username,
      timestamp: new Date().toISOString(),
      reason
    });
    await writeAltarState(next, "Altar " + action + ": " + routeId, state.sha);
    return sendProtectedJson(response, 200, {
      ok: true,
      routeId,
      supervision: routeSupervision(next, routeId)
    });
  } catch (error) {
    return sendProtectedJson(response, 503, { ok: false, reason: "supervision_unavailable" });
  }
}

async function readRoutesFile() {
  const result = await fetch(contentsUrl(), {
    method: "GET",
    headers: requestHeaders()
  });

  if (result.status === 404) return { routes: [], sha: null };
  if (!result.ok) throw knownError("routes_unavailable", result.status);

  const file = await result.json();
  let routes;
  try {
    const text = Buffer.from(file.content || "", "base64").toString("utf8");
    routes = JSON.parse(text || "[]");
  } catch (error) {
    throw knownError("json_conflict", 409);
  }
  if (!Array.isArray(routes)) throw knownError("json_conflict", 409);
  return { routes, sha: file.sha || null };
}

async function readRoutes() {
  const current = await readRoutesFile();
  return current.routes;
}

async function writeRoutesFile({ content, message, sha }) {
  const body = {
    message,
    content: Buffer.from(content, "utf8").toString("base64"),
    branch
  };
  if (sha) body.sha = sha;

  const result = await fetch(contentsUrl(), {
    method: "PUT",
    headers: requestHeaders(true),
    body: JSON.stringify(body)
  });

  if (result.status === 401 || result.status === 403) throw knownError("token_invalid", 401);
  if (result.status === 409 || result.status === 422) throw knownError("commit_conflict", 409);
  if (!result.ok) throw knownError("network_failed", result.status);
  return result.json();
}

function projectPublicRoutes(routes, now = new Date(), supervisionRoutes = {}) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const candidates = (Array.isArray(routes) ? routes : []).map(function (route, index) {
    return { route, index, eventMs: eventTimeMs(route) };
  }).filter(function (item) {
    const supervision = routeSupervision({ routes: supervisionRoutes, audit: [] }, item.route && (item.route.routeId || item.route.id));
    return Number.isFinite(item.eventMs) && supervision.status === "active";
  });

  const upcoming = candidates.filter((item) => item.eventMs >= nowMs)
    .sort(compareAscending);
  const past = candidates.filter((item) => item.eventMs < nowMs)
    .sort(compareDescending);
  const selected = upcoming.slice(0, 3);

  if (selected.length < 3) {
    selected.push(...past.slice(0, 3 - selected.length));
  }

  return selected.map(function (item, index) {
    return { ...item.route, slot: presentationSlots[index] };
  });
}

function projectCalendarRoutes(routes, supervisionRoutes = {}) {
  return (Array.isArray(routes) ? routes : []).filter(function (route) {
    const supervision = routeSupervision({ routes: supervisionRoutes, audit: [] }, route && (route.routeId || route.id));
    return Number.isFinite(eventTimeMs(route)) && supervision.status === "active";
  }).map(function (route) {
    return { ...route, slot: "" };
  });
}

function privateRoutesForLeader(routes, publisher, all = false) {
  const owned = (Array.isArray(routes) ? routes : []).filter(function (route) {
    return belongsToPublisher(route, publisher);
  }).sort(function (left, right) {
    return String(right.updatedAt || right.createdAt || "").localeCompare(String(left.updatedAt || left.createdAt || ""));
  });

  if (!owned.length) return [];
  return (all ? owned : [owned[0]]).map(function (route) {
    return { ...route, slot: "" };
  });
}

function belongsToPublisher(route, publisher) {
  if (!route || !publisher) return false;
  if (route.leaderId && route.leaderId === publisher.id) return true;
  return normalizeLeader(route.leader) === normalizeLeader(publisher.username);
}

function compareAscending(left, right) {
  return left.eventMs - right.eventMs || left.index - right.index;
}

function compareDescending(left, right) {
  return right.eventMs - left.eventMs || left.index - right.index;
}

function eventTimeMs(route) {
  if (!route || typeof route !== "object") return NaN;
  const dateMatch = String(route.date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = String(route.time || "00:00").match(/^(\d{1,2}):(\d{2})/);
  if (!dateMatch || !timeMatch) return NaN;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return NaN;

  const timezone = validTimezone(route.timezone) ? route.timezone : "Asia/Shanghai";
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidate = localAsUtc;

  for (let pass = 0; pass < 2; pass += 1) {
    const parts = zonedParts(candidate, timezone);
    if (!parts) return NaN;
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
    candidate = localAsUtc - (represented - candidate);
  }

  return candidate;
}

function zonedParts(ms, timezone) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date(ms));
    const values = {};
    parts.forEach((part) => {
      if (part.type !== "literal") values[part.type] = Number(part.value);
    });
    return values;
  } catch (error) {
    return null;
  }
}

function validTimezone(timezone) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: String(timezone || "") });
    return Boolean(timezone);
  } catch (error) {
    return false;
  }
}

function normalizeLeader(value) {
  return String(value || "").trim().toLowerCase();
}

function requestScope(request) {
  try {
    const url = new URL(request.url || "/api/routes", "https://budao.org");
    return url.searchParams.get("scope") || "";
  } catch (error) {
    return "";
  }
}

function contentsUrl() {
  return "https://api.github.com/repos/" + owner + "/" + repo + "/contents/" + routesPath + "?ref=" + branch;
}

function requestHeaders(json) {
  const headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "budao-routes-reader",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (json) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  return headers;
}

function setCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(response, status, body) {
  response.status(status).json(body);
}

function knownError(reason, status) {
  const error = new Error(reason);
  error.reason = reason;
  error.status = status;
  return error;
}

module.exports.projectPublicRoutes = projectPublicRoutes;
module.exports.eventTimeMs = eventTimeMs;
module.exports.privateRoutesForLeader = privateRoutesForLeader;
module.exports.belongsToPublisher = belongsToPublisher;
module.exports.handleLeaderStatusAction = handleLeaderStatusAction;
module.exports.handleAltarRead = handleAltarRead;
module.exports.handleAltarAction = handleAltarAction;
