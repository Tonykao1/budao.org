(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BudaoRouteTime = api;
}(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  // Interpret wall times in the route's zone, independent of the host/device.
  const formats = new Map();
  const cache = new Map();
  function formatter(zone) {
    if (formats.has(zone)) return formats.get(zone);
    if (typeof zone !== "string" || !/^[A-Za-z][A-Za-z0-9_+./-]*$/.test(zone)) return null;
    try {
      const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit",
        day: "2-digit", hour: "2-digit", minute: "2-digit"
      });
      if (formats.size >= 64) formats.clear();
      formats.set(zone, fmt);
      return fmt;
    } catch (_) { return null; }
  }

  function offsetAt(fmt, ms) {
    const fields = {};
    for (const part of fmt.formatToParts(ms)) {
      if (part.type !== "literal") fields[part.type] = Number(part.value);
    }
    return Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour % 24, fields.minute) - ms;
  }

  function label(ms) {
    const minutes = Math.round(Math.abs(ms) / 60000);
    return "UTC" + (ms < 0 ? "-" : "+") + String(Math.floor(minutes / 60)).padStart(2, "0") +
      ":" + String(minutes % 60).padStart(2, "0");
  }

  function resolve(date, time, zone) {
    const fmt = formatter(zone);
    if (!fmt) return { error: "invalid_timezone" };
    const d = String(date || "").match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    const t = String(time || "00:00").match(/^(\d{1,2})[:：](\d{1,2})(?!\d)/);
    if (!d || !t || +t[1] > 23 || +t[2] > 59) return { error: "invalid_datetime" };
    const wall = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
    const check = new Date(wall);
    if (check.getUTCMonth() !== +d[2] - 1 || check.getUTCDate() !== +d[3]) return { error: "invalid_datetime" };
    const key = zone + ":" + wall;
    if (cache.has(key)) return cache.get(key);
    // Test offsets on both sides of a transition. Never shift a missing hour
    // forward silently. During a fold the earlier occurrence wins on all clients.
    const day = 86400000;
    const offsets = new Set([offsetAt(fmt, wall - day), offsetAt(fmt, wall + day)]);
    const matches = Array.from(offsets, offset => wall - offset)
      .filter(ms => ms + offsetAt(fmt, ms) === wall).sort((a, b) => a - b);
    const result = matches.length ? {
      ms: matches[0], label: label(wall - matches[0]), repeated: matches.length > 1
    } : { error: "nonexistent_local_time" };
    if (cache.size >= 256) cache.clear();
    cache.set(key, result);
    return result;
  }

  function valid(zone) { return Boolean(formatter(zone)); }
  return { valid, resolve };
}));
