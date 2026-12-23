const test = require("node:test");
const assert = require("node:assert/strict");
const { describe } = require("../calendar-regions");

test("Mainland lunar dates and solar terms cover each civil day, including leap May", () => {
  for (let y=2026; y<=2030; y++) {
    let count=0;
    for (let t=Date.UTC(y,0,1); t<Date.UTC(y+1,0,1); t+=86400000) {
      const info = describe(new Date(t).toISOString().slice(0,10),"CN");
      assert.match(info.lunar,/月[初十廿二三].$/);
      if (/小寒|大寒|立春|雨水|惊蛰|春分|清明|谷雨|立夏|小满|芒种|夏至|小暑|大暑|立秋|处暑|白露|秋分|寒露|霜降|立冬|小雪|大雪|冬至/.test(info.festival)) count++;
    }
    assert.equal(count,24);
  }
  assert.equal(describe("2028-06-27","CN").lunar,"闰五月初五");
  assert.equal(describe("2028-06-27","CN").festival,"");
  assert.equal(describe("2026-12-22","CN").festival,"冬至");
});
test("Official schedule is separate from observances", () => {
  assert.equal(describe("2027-02-05","CN").festival,"除夕");
  assert.equal(describe("2027-02-06","CN").festival,"春节");
  assert.equal(describe("2027-02-13","CN").shift,"休");
  assert.equal(describe("2027-02-14","CN").shift,"班");
  assert.equal(describe("2028-01-26","CN").shift,"");
  assert.equal(describe("2027-09-15","CN").festival,"中秋");
});
test("Regional labels stay local", () => {
  for (const [md,region,name] of [["04-14","TH","宋干节"],["01-11","JP","成人日"],["10-09","KR","韩文日"],["11-25","US","感恩节"],["10-12","ES","国庆节"]]) {
    const key="2027-"+md;
    assert.equal(describe(key,region).festival,name);
    assert.equal(describe(key,"GLOBAL").label,"");
  }
  assert.equal(describe("2026-12-25","GLOBAL").festival,"圣诞节");
});

test("Solar terms remain visible in every region and take priority on shared dates", () => {
  for (const region of ["CN","TH","JP","KR","US","ES","GLOBAL"]) {
    assert.equal(describe("2026-12-22",region).label,"冬至");
    assert.equal(describe("2027-01-05",region).label,"小寒");
    assert.equal(describe("2027-01-20",region).label,"大寒");
  }
  const shared = describe("2026-05-05","JP");
  assert.equal(shared.label,"立夏");
  assert.match(shared.detail,/儿童节 · 立夏/);
  assert.equal(shared.lunar,"");
});
