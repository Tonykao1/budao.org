(function () {
  "use strict";
  // Hong Kong Observatory Gregorian/Lunar conversion tables (UTC+8).
  // https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/{year}.pdf
  // Month starts in MMDD, then the two solar term days for each month.
  const tables = {
    2026: { months: "0119 0217 0319 0417 0517 0615 0714 0813 0911 1010 1109 1209", terms: [5, 20, 4, 18, 5, 20, 5, 20, 5, 21, 5, 21, 7, 23, 7, 23, 7, 23, 8, 23, 7, 22, 7, 22] },
    2027: { months: "0108 0206 0308 0407 0506 0605 0704 0802 0901 0930 1029 1128 1228", terms: [5, 20, 4, 19, 6, 21, 5, 20, 6, 21, 6, 21, 7, 23, 8, 23, 8, 23, 8, 23, 7, 22, 7, 22] },
    2028: { months: "0126 0225 0326 0425 0524 0623 0722 0820 0919 1018 1116 1216", terms: [6, 20, 4, 19, 5, 20, 4, 19, 5, 20, 5, 21, 6, 22, 7, 22, 7, 22, 8, 23, 7, 22, 6, 21] },
    2029: { months: "0115 0213 0315 0414 0513 0612 0711 0810 0908 1008 1106 1205", terms: [5, 20, 3, 18, 5, 20, 4, 20, 5, 21, 5, 21, 7, 22, 7, 23, 7, 23, 8, 23, 7, 22, 7, 21] },
    2030: { months: "0104 0203 0304 0403 0502 0601 0701 0730 0829 0927 1027 1125 1225", terms: [5, 20, 4, 18, 5, 20, 5, 20, 5, 21, 5, 21, 7, 23, 7, 23, 7, 23, 8, 23, 7, 22, 7, 22] },
  };
  const monthNames = "正月 二月 三月 四月 五月 六月 七月 八月 九月 十月 冬月 腊月".split(" ");
  const dayNames = "初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十".split(" ");
  const terms = "小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至".split(" ");
  const starts = [[Date.UTC(2025,11,20), "冬月"]];
  let month = 11;
  for (const [year, table] of Object.entries(tables)) {
    for (const md of table.months.split(" ")) {
      const leap = year === "2028" && md === "0623";
      starts.push([Date.UTC(+year, +md.slice(0,2)-1, +md.slice(2)), leap ? "闰五月" : monthNames[month++ % 12]]);
    }
  }

  // 国务院办公厅年度通知。只对已核对的年份标休、班。
  const shifts = {
    2026: { off: [[101,103],[215,223],[404,406],[501,505],[619,621],[925,927],[1001,1007]], work: [104,214,228,509,920,1010] },
    2027: { off: [[101,103],[205,213],[403,405],[501,505],[609,609],[915,915],[1001,1007]], work: [131,214,508,926,1009] }
  };
  const festivals = { 正月初一:"春节", 正月十五:"元宵", 五月初五:"端午", 七月初七:"七夕", 八月十五:"中秋", 九月初九:"重阳" };
  const regions = { AUTO:"自动", CN:"中国大陆", JP:"日本", KR:"韩国", TH:"泰国", US:"美国", ES:"西班牙", GLOBAL:"通用" };
  // Cultural observances, independent of statutory days off.
  const dates = {
    CN: {501:"劳动节", 601:"儿童节", 1001:"国庆节"},
    JP: {101:"元日", 211:"建国纪念日", 223:"天皇诞生日", 429:"昭和日", 503:"宪法纪念日", 504:"绿之日", 505:"儿童节", 811:"山之日", 1103:"文化日", 1123:"勤劳感谢日", 1231:"大晦日"},
    KR: {301:"三一节", 505:"儿童节", 606:"显忠日", 815:"光复节", 1003:"开天节", 1009:"韩文日"},
    TH: {413:"宋干节", 414:"宋干节", 415:"宋干节", 501:"劳动节", 812:"母亲节", 1205:"父亲节", 1210:"宪法日", 1231:"跨年夜"},
    US: {619:"六月节", 704:"独立日", 1111:"退伍军人节"},
    ES: {106:"三王节", 501:"劳动节", 1012:"国庆节", 1206:"宪法日"}
  };
  const mondays = { JP:{12:"成人日", 73:"海之日", 93:"敬老日", 102:"体育日"}, US:{13:"马丁·路德·金纪念日", 23:"华盛顿诞辰", 91:"劳动节"} };
  // The Chinese walk page shares the traditional UTC+8 term dates across regions.
  function solarTerm(y,m,d) {
    if (!tables[y]) return "";
    const index = (m-1)*2;
    for (let j=index; j<index+2; j++) if (tables[y].terms[j] === d) return terms[j];
    return "";
  }
  function describe(key, region) {
    const [y,m,d] = key.split("-").map(Number);
    const md = m*100+d;
    const time = Date.UTC(y,m-1,d);
    const weekday = new Date(time).getUTCDay();
    const week = Math.ceil(d/7);
    const names = [(dates[region] || {})[md] || ({101:"元旦",1224:"平安夜",1225:"圣诞节"})[md]];
    if (weekday === 1) names.push((mondays[region] || {})[m*10+week]);
    if (region === "US" && m === 11 && weekday === 4 && week === 4) names.push("感恩节");
    if (region === "US" && m === 5 && weekday === 1 && d >= 25) names.push("阵亡将士纪念日");
    let lunar = "", short = "", shift = "";
    if (region === "CN") {
      if (tables[y]) {
        const i = starts.findIndex(row => row[0] > time);
        const [first, name] = starts[i < 0 ? starts.length-1 : i-1];
        const offset = (time-first)/86400000;
        lunar = name + dayNames[offset];
        short = offset ? dayNames[offset] : name;
        names.push(festivals[lunar]);
        if (i > 0 && starts[i][1] === "正月" && starts[i][0]-time === 86400000) names.push("除夕");
      }
      const plan = shifts[y];
      if (plan) shift = plan.work.includes(md) ? "班" : plan.off.some(([a,b]) => a<=md && md<=b) ? "休" : "";
    }
    const term = solarTerm(y,m,d);
    names.push(term);
    const festival = names.filter(Boolean).join(" · ");
    const label = term || (festival === "圣诞节" ? "圣诞" : festival || short);
    const detail = [key, lunar, festival, shift === "班" ? "补班" : shift ? "放假" : ""].filter(Boolean).join(" · ");
    return { label, detail, shift, festival, lunar, term };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { describe };
    return;
  }
  const host = document.getElementById("budaoCalendar");
  if (!host) return;
  const bar = document.createElement("div");
  bar.className = "calendar-local";
  const select = document.createElement("select");
  select.setAttribute("aria-label","日历地区");
  for (const [code,name] of Object.entries(regions)) select.add(new Option(name,code));
  const storageKey = "budao.calendar.region";
  const valid = code => Object.prototype.hasOwnProperty.call(regions,code) && code !== "AUTO";
  try {
    const saved = localStorage.getItem(storageKey);
    if (valid(saved)) select.value = saved;
  } catch {}
  const detail = document.createElement("output");
  bar.append(select,detail);
  host.prepend(bar);
  let detected = "GLOBAL";
  function paint() {
    const region = select.value === "AUTO" ? detected : select.value;
    select.options[0].text = "自动 · " + regions[detected];
    detail.textContent = "";
    let afterToday = false;
    let nextTerm = "";
    host.querySelectorAll("[data-local-day]").forEach(slot => {
      const info = describe(slot.dataset.localDay,region);
      if (afterToday && info.term && !nextTerm) {
        const [,m,d] = slot.dataset.localDay.split("-");
        nextTerm = info.term + " " + Number(m) + "月" + Number(d) + "日";
      }
      if (slot.closest(".is-today")) {
        afterToday = true;
        detail.textContent = info.detail;
      }
      slot.replaceChildren();
      if (!info.label) return;
      const item = document.createElement("button");
      item.type = "button";
      item.className = info.festival ? "festival" : "";
      item.title = info.detail;
      item.setAttribute("aria-label", info.detail);
      item.textContent = info.label.length > 3 ? info.label.slice(0,2)+"…" : info.label;
      if (info.shift) {
        const badge = document.createElement("small");
        badge.textContent = info.shift;
        item.append(badge);
      }
      item.onclick = () => { detail.textContent = info.detail; };
      slot.append(item);
    });
    if (nextTerm) detail.textContent += " · " + nextTerm;
  }
  host.addEventListener("calendar-render",paint);
  select.onchange = () => {
    try { localStorage.setItem(storageKey,select.value); } catch {}
    paint();
  };
  paint();
  fetch("/api/routes?scope=calendar-region",{cache:"no-store",credentials:"omit"})
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (!data || !valid(data.country)) return;
      detected = data.country;
      if (select.value === "AUTO") paint();
      else select.options[0].text = "自动 · " + regions[detected];
    }).catch(() => {});
})();
