"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const clock = require("../route-time");
const api = require("../api/routes");
const { validateRoute } = require("../api/_security/route-schema");

test("local meeting time, fractional zones, date line and seasonal changes agree across clients", () => {
  for (const [timezone, date, label, iso] of [
    ["Asia/Bangkok", "2026-12-26", "UTC+07:00", "2026-12-25T23:30Z"],
    ["Asia/Shanghai", "2026-12-26", "UTC+08:00", "2026-12-25T22:30Z"],
    ["Asia/Kathmandu", "2026-12-26", "UTC+05:45", "2026-12-26T00:45Z"],
    ["America/St_Johns", "2026-12-26", "UTC-03:30", "2026-12-26T10:00Z"],
    ["Pacific/Kiritimati", "2026-12-26", "UTC+14:00", "2026-12-25T16:30Z"],
    ["Pacific/Chatham", "2026-12-26", "UTC+13:45", "2026-12-25T16:45Z"],
    ["America/Los_Angeles", "2026-07-01", "UTC-07:00", "2026-07-01T13:30Z"],
    ["America/Los_Angeles", "2026-12-26", "UTC-08:00", "2026-12-26T14:30Z"]
  ]) {
    const event = clock.resolve(date, "06:30", timezone);
    assert.equal(event.label, label);
    assert.equal(event.ms, Date.parse(iso));
    assert.equal(api.eventTimeMs({ date, time: "6:30", timezone }), event.ms);
  }
});

test("reject invalid zones and DST gaps, disambiguate repeated hours consistently", () => {
  const route = { title: "Walk", timezone: "America/New_York", date: "2026-03-08", time: "02:30" };
  assert.equal(validateRoute(route).error, "nonexistent_local_time");
  assert.equal(validateRoute({ ...route, timezone: "Asia/Phuket" }).error, "invalid_timezone");
  assert.equal(validateRoute({ ...route, timezone: "Asia/Bangkok" }).value.timezone, "Asia/Bangkok");
  const repeat = clock.resolve("2026-11-01", "01:30", route.timezone);
  assert.equal(repeat.repeated, true);
  assert.equal(repeat.ms, Date.parse("2026-11-01T05:30Z"));
  assert.equal(api.eventTimeMs({timezone:"Europe/London",date:"2026-10-25",time:"01:30"}), Date.parse("2026-10-25T00:30Z"));
  assert.equal(api.eventTimeMs({date:"2026-12-26",time:"00:00"}), Date.parse("2026-12-25T16:00Z"));
});

test("global picker finds Phuket by local, English and Chinese names, including fallback", () => {
  const picker = require("../route-zone-picker");
  const supported = Intl.supportedValuesOf;
  try {
    for (const enumerate of [supported, undefined]) {
      Intl.supportedValuesOf = enumerate;
      const list = picker.catalog();
      assert.ok(list.length > 400);
      for (const q of ["普吉岛", "Phuket", "曼谷", "泰国", "Thailand", "ภูเก็ต", "Asia/Bangkok"]) {
        assert.deepEqual(picker.search(list, q).map(item => item.id), ["Asia/Bangkok"]);
      }
      assert.ok(picker.search(list, "加德满都").some(item => item.id === "Asia/Kathmandu"));
      assert.ok(picker.search(list, "new york").some(item => item.id === "America/New_York"));
      for (const { id } of list) assert.ok(clock.resolve("2026-12-26", "06:30", id).label, id);
    }
  } finally { Intl.supportedValuesOf = supported; }
});

test("public countdown and offset match the server even on different devices", () => {
  const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "../test.html"), "utf8");
  const ctx = { window: { BudaoRouteTime: clock }, Date: { now: () => Date.parse("2026-12-25T23:00Z") } };
  require("node:vm").runInNewContext(html.slice(html.indexOf("function getUtcLabel("), html.indexOf("function normalizeDate(")), ctx);
  assert.equal(ctx.getUtcLabel("Asia/Kathmandu","2026-12-26","06:30"), "UTC+05:45");
  const event = { date: "2026-12-26", time: "06:30", timezone: "Asia/Bangkok", duration: 120 };
  assert.equal(ctx.getEventState(event).diff, 30 * 60000);
  assert.equal(ctx.getEventState(event).state, "countdown");
});

test("both editors can filter, explicitly select, clear and restore without changing the stored zone", () => {
  const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
  class Element extends EventTarget {
    constructor(text = "", value = "") {
      super();
      this.text = text;
      this.value = value;
      this.children = [];
    }
    get options() { return this.children.flatMap(node => node.children.length ? node.children : [node]); }
    appendChild(node) { this.children.push(node); }
    insertBefore(node) { this.children.unshift(node); }
    replaceChildren() { this.children = []; }
  }
  const context = {window:{BudaoRouteTime:clock}, document:{createElement:()=>new Element()}, Option:Element, Event};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../route-zone-picker.js"),"utf8"), context);
  for (const [page,dateKey,timeKey] of [["tent.html","trailDate","meetingTime"],["mobile-tent.html","date","time"]]) {
    const html = fs.readFileSync(path.join(__dirname,"..",page),"utf8");
    const select = new Element("", "Asia/Shanghai");
    const markup = html.split('<select name="timezone">')[1].split("</select>")[0];
    for (const option of markup.matchAll(/value="([^"]+)"/g)) select.appendChild(new Element("",option[1]));
    const search = new Element(), hint = new Element();
    const form = {
      elements:{timezone:select, [dateKey]:new Element("", "2026-12-26"), [timeKey]:new Element("", "06:30")},
      querySelector: s => s === "[data-zone-search]" ? search : hint
    };
    const picker = context.window.BudaoZonePicker.mount(form,dateKey,timeKey);
    assert.equal(select.value, "Asia/Shanghai");
    search.value = "Phuket";
    search.dispatchEvent(new Event("input"));
    assert.equal(select.options.length, 2);
    assert.equal(picker.value(), "Asia/Shanghai");
    assert.ok(picker.issue());
    select.value = select.options[1].value;
    select.dispatchEvent(new Event("change"));
    assert.equal(picker.value(), "Asia/Bangkok");
    assert.match(hint.textContent, /UTC\+07:00/);
    assert.equal(search.value, "");
    picker.restore("Asia/Kathmandu");
    assert.equal(picker.value(), "Asia/Kathmandu");
    assert.match(hint.textContent, /UTC\+05:45/);
    picker.restore("US/Pacific");
    assert.ok(select.options.some(item => item.value === "US/Pacific"));
    assert.equal(picker.issue(), "");
    picker.restore("Invalid/Unknown");
    assert.ok(picker.issue());
  }
});
