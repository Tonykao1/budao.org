(function (root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root && root.document) {
    root.BudaoCalendar = api;
    const host = root.document.getElementById("budaoCalendar");
    if (host) {
      api.mount(host, new Date());
      root.addEventListener("resize", function () {
        api.centerToday(host);
      });
    }

    const routeGrid = root.document.getElementById("routeGrid");
    if (routeGrid) {
      api.mountMobileRouteOrdering(routeGrid, root);
    }
  }
}(typeof window !== "undefined" ? window : null, function () {
  const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const weekdayNames = ["日", "一", "二", "三", "四", "五", "六"];
  const stepTypeLabels = {
    pioneer: "先锋",
    budao: "步道",
    march: "行军",
    camp: "营会",
    fellowship: "同道"
  };
  const allowedStepTypes = ["pioneer", "budao", "march", "camp", "fellowship"];
  // Activity kind is distinct from the live availability of an individual walk.
  const legendTypes = [
    { type: "budao", label: "步道", participation: "查看报名", description: "标准步道，欢迎了解；以活动详情及报名入口为准。" },
    { type: "pioneer", label: "先锋", participation: "须先确认", description: "线路探索；请先向带领人确认经验与参与要求。" },
    { type: "march", label: "行军", participation: "按条件参与", description: "具有挑战性的同行；请核对体力及装备要求。" },
    { type: "camp", label: "营会", participation: "按对象参与", description: "主题营会；请核对招募对象及报名条件。" },
    { type: "fellowship", label: "同道", participation: "内部邀请", description: "内部或定向聚会，不开放公开报名。" }
  ];
  const legendState = new WeakMap();

  function stateForLegend(host) {
    if (!legendState.has(host)) legendState.set(host, { selected: "", preview: "", pinnedKey: "" });
    return legendState.get(host);
  }

  function renderLegend() {
    return '<div class="budao-calendar-legend" role="group" aria-label="足迹图例与参与方式">' +
      '<div class="budao-calendar-legend-items">' +
      legendTypes.map(function (item) {
        return '<button type="button" class="budao-calendar-legend-item" data-legend-type="' + item.type +
          '" aria-pressed="false" aria-label="' + item.label + '，' + item.participation +
          '" aria-describedby="budaoCalendarLegendStatus">' +
          '<span class="budao-calendar-legend-name"><span aria-hidden="true" class="budao-calendar-legend-print budao-calendar-step-mark--' +
          item.type + '"></span>' + item.label + '</span><small>' + item.participation + '</small></button>';
      }).join("") +
      '</div><p id="budaoCalendarLegendStatus" class="budao-calendar-legend-status" aria-live="polite">' +
      '点击图例高亮 · 点击日期足迹查看活动</p></div>';
  }

  function syncLegend(host) {
    const state = stateForLegend(host);
    const active = state.preview || state.selected;
    const marks = Array.from(host.querySelectorAll("[data-route-date]"));
    const item = legendTypes.find(function (entry) { return entry.type === active; });
    marks.forEach(function (mark) {
      // No layout, transform, size, color, or date is changed.
      mark.classList.toggle("is-legend-muted", Boolean(active && mark.dataset.routeType !== active));
      mark.setAttribute("aria-pressed", String(mark.dataset.routeDate + "|" + mark.dataset.routeType === state.pinnedKey));
    });
    host.querySelectorAll("[data-legend-type]").forEach(function (button) {
      const type = button.dataset.legendType;
      button.setAttribute("aria-pressed", String(type === state.selected));
      button.classList.toggle("is-legend-active", type === active);
    });
    const status = host.querySelector(".budao-calendar-legend-status");
    if (!status) return;
    const count = marks.filter(function (mark) { return mark.dataset.routeType === active; }).length;
    const message = item
      ? item.description + (count ? "" : " 暂无此类足迹。")
      : "点击图例高亮 · 点击日期足迹查看活动";
    if (status.textContent !== message) status.textContent = message;
  }

  function installLegend(host) {
    const state = stateForLegend(host);
    function legendButton(target) {
      return target && target.closest && target.closest("[data-legend-type]");
    }
    function setPreview(type) {
      state.preview = type || "";
      syncLegend(host);
    }
    host.addEventListener("pointerover", function (event) {
      if (event.pointerType === "touch") return;
      const button = legendButton(event.target);
      if (button) setPreview(button.dataset.legendType);
    });
    host.addEventListener("pointerout", function (event) {
      if (event.pointerType === "touch") return;
      const button = legendButton(event.target);
      if (button && !button.contains(event.relatedTarget)) setPreview("");
    });
    host.addEventListener("focusin", function (event) {
      const button = legendButton(event.target);
      if (button && button.matches(":focus-visible")) setPreview(button.dataset.legendType);
    });
    host.addEventListener("focusout", function (event) {
      if (legendButton(event.target)) setPreview("");
    });
    host.addEventListener("click", function (event) {
      const button = legendButton(event.target);
      if (!button) return;
      const type = button.dataset.legendType;
      state.selected = state.selected === type ? "" : type;
      state.preview = "";
      syncLegend(host);
    });
    host.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      state.selected = "";
      setPreview("");
    });
  }

  const baseStepSchedule = {
    "2026-09-04": ["fellowship"],
    "2026-09-05": ["budao", "pioneer"],
    "2026-09-11": ["pioneer"],
    "2026-09-12": ["budao"],
    "2026-09-13": ["budao"],
    "2026-09-19": ["budao"],
    "2026-09-20": ["budao"]
  };

  function dateKey(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }

  function stepsForDate(key, schedule) {
    const scheduled = (schedule || baseStepSchedule)[key] || [];
    return scheduled.filter(function (type, index) {
      return scheduled.indexOf(type) === index;
    });
  }

  function isDateKey(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
  }

  function addStep(schedule, date, type) {
    if (!isDateKey(date) || allowedStepTypes.indexOf(type) < 0) {
      return;
    }

    if (!schedule[date]) {
      schedule[date] = [];
    }

    if (schedule[date].indexOf(type) < 0) {
      schedule[date].push(type);
    }
  }

  function routeType(value) {
    const type = String(value || "budao").trim().toLowerCase();
    return allowedStepTypes.indexOf(type) >= 0 ? type : "budao";
  }

  function mergeStepSchedule(base, events, routes) {
    const merged = {};

    Object.keys(base || {}).forEach(function (date) {
      merged[date] = (base[date] || []).slice();
    });

    (Array.isArray(events) ? events : []).forEach(function (event) {
      if (!event || event.type === "none") return;
      addStep(merged, event.date, event.type);
    });

    (Array.isArray(routes) ? routes : []).forEach(function (route) {
      if (!route) return;
      const type = routeType(route.calendarType);
      if (route.calendarType === "none") return;
      addStep(merged, route.date, type);
    });

    return merged;
  }

  function cancellationIdentity(item, type, source) {
    const routeId = String(item && (item.routeId || item.id) || "").trim();
    const date = String(item && item.date || "");
    if (routeId) return ["route", routeId, date, type].join("|");
    return [source || "unknown", String(item && item.slot || ""), date, type, String(item && item.title || "")].join("|");
  }

  function mergeCancellationSchedule(events, routes) {
    const records = new Map();

    function remember(item, type, source) {
      if (!item || !isDateKey(item.date) || allowedStepTypes.indexOf(type) < 0) return;
      const key = cancellationIdentity(item, type, source);
      records.set(key, {
        date: item.date,
        type,
        status: item.status === "cancelled" ? "cancelled" : "scheduled"
      });
    }

    (Array.isArray(events) ? events : []).forEach(function (event) {
      if (!event || event.type === "none") return;
      remember(event, routeType(event.type), event.source || "event");
    });

    // Live route state deliberately overwrites a same-route ledger record for
    // the same date/type, so cancellation is visible immediately while the
    // calendar ledger workflow catches up.
    (Array.isArray(routes) ? routes : []).forEach(function (route) {
      if (!route || route.calendarType === "none") return;
      remember(route, routeType(route.calendarType), "route");
    });

    const groups = new Map();
    records.forEach(function (record) {
      const key = record.date + "|" + record.type;
      const group = groups.get(key) || { date: record.date, type: record.type, active: false, cancelled: false };
      if (record.status === "cancelled") group.cancelled = true;
      else group.active = true;
      groups.set(key, group);
    });

    const schedule = {};
    groups.forEach(function (group) {
      if (group.cancelled && !group.active) addStep(schedule, group.date, group.type);
    });
    return schedule;
  }

  function dayRecord(date, todayKey, schedule, cancellationSchedule) {
    const key = dateKey(date);
    return {
      year: date.getFullYear(),
      monthIndex: date.getMonth(),
      day: date.getDate(),
      weekday: weekdayNames[date.getDay()],
      weekend: date.getDay() === 0 || date.getDay() === 6,
      isToday: key === todayKey,
      dateKey: key,
      steps: stepsForDate(key, schedule),
      cancelledSteps: stepsForDate(key, cancellationSchedule || {})
    };
  }

  function monthRecord(year, monthIndex, days, label, todayKey, schedule, cancellationSchedule) {
    return {
      year,
      monthIndex,
      label,
      monthText: String(monthIndex + 1) + "月",
      monthEnglish: monthNames[monthIndex],
      days: days.map(function (date) { return dayRecord(date, todayKey, schedule, cancellationSchedule); })
    };
  }

  function buildCalendarModel(now, schedule, cancellationSchedule) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayKey = dateKey(today);
    const year = today.getFullYear();
    const monthIndex = today.getMonth();

    // Keep the approved day spacing, but make the rolling window visually symmetric:
    // 22 days before today + today + 22 days after today.
    const rangeStart = new Date(year, monthIndex, today.getDate() - 22);
    const rangeEnd = new Date(year, monthIndex, today.getDate() + 22);

    function daysForMonth(targetYear, targetMonthIndex) {
      const monthStart = new Date(targetYear, targetMonthIndex, 1);
      const monthEnd = new Date(targetYear, targetMonthIndex + 1, 0);

      if (rangeEnd < monthStart || rangeStart > monthEnd) {
        return [];
      }

      const firstDay = rangeStart > monthStart ? rangeStart.getDate() : 1;
      const lastDay = rangeEnd < monthEnd ? rangeEnd.getDate() : monthEnd.getDate();
      const days = [];

      for (let day = firstDay; day <= lastDay; day += 1) {
        days.push(new Date(targetYear, targetMonthIndex, day));
      }

      return days;
    }

    const previousMonthEnd = new Date(year, monthIndex, 0);
    const nextMonthStart = new Date(year, monthIndex + 1, 1);
    const previousDays = daysForMonth(previousMonthEnd.getFullYear(), previousMonthEnd.getMonth());
    const currentDays = daysForMonth(year, monthIndex);
    const nextDays = daysForMonth(nextMonthStart.getFullYear(), nextMonthStart.getMonth());

    return {
      previous: monthRecord(previousMonthEnd.getFullYear(), previousMonthEnd.getMonth(), previousDays, "", todayKey, schedule || baseStepSchedule, cancellationSchedule),
      current: monthRecord(year, monthIndex, currentDays, "", todayKey, schedule || baseStepSchedule, cancellationSchedule),
      next: monthRecord(nextMonthStart.getFullYear(), nextMonthStart.getMonth(), nextDays, "", todayKey, schedule || baseStepSchedule, cancellationSchedule)
    };
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderStepMarks(day) {
    const steps = (day.steps || []).slice(0, 3);
    const cancelledSteps = day.cancelledSteps || [];
    if (!steps.length) {
      return "";
    }

    const label = steps.map(function (type) {
      return (stepTypeLabels[type] || type) + (cancelledSteps.indexOf(type) >= 0 ? "（已取消）" : "");
    }).join("、");

    const marks = steps.map(function (type) {
      const cancelled = cancelledSteps.indexOf(type) >= 0;
      return "<button type=\"button\" class=\"budao-calendar-step-mark budao-calendar-step-mark--" + escapeHtml(type) + (cancelled ? " is-cancelled" : "") + "\" data-route-date=\"" + escapeHtml(day.dateKey) + "\" data-route-type=\"" + escapeHtml(type) + "\" aria-pressed=\"false\" aria-label=\"查看" + escapeHtml(day.dateKey + " " + (stepTypeLabels[type] || type)) + "路线\"></button>";
    }).join("");

    return "<div class=\"budao-calendar-step-stack\" data-count=\"" + steps.length + "\" aria-label=\"" + escapeHtml(label) + "\">" + marks + "</div>";
  }

  function renderMonth(month) {
    const days = month.days.map(function (day) {
      const classes = ["budao-calendar-day"];
      if (day.weekend) classes.push("is-weekend");
      if (day.isToday) classes.push("is-today");

      return "<div class=\"" + classes.join(" ") + "\">" +
        "<div class=\"budao-calendar-weekday\">" +
          (day.isToday ? "<span class=\"budao-calendar-today-marker\" aria-hidden=\"true\"></span>" : "") +
          "<span>" + escapeHtml(day.weekday) + "</span>" +
        "</div>" +
        "<div class=\"budao-calendar-number\"><span>" + day.day + "</span></div>" +
        '<div data-local-day="' + day.dateKey + '"></div>' +
        renderStepMarks(day) +
      "</div>";
    }).join("");

    return "<section class=\"budao-calendar-month\" style=\"--budao-calendar-days:" + month.days.length + "\">" +
      "<div class=\"budao-calendar-month-head\">" +
        "<div class=\"budao-calendar-month-name\"><strong>" + escapeHtml(month.monthText) + "</strong><small>" + escapeHtml(month.monthEnglish) + "</small></div>" +
        "<span class=\"budao-calendar-rule\"></span>" +
      "</div>" +
      "<div class=\"budao-calendar-period\">" + escapeHtml(month.label) + "</div>" +
      "<div class=\"budao-calendar-days\">" + days + "</div>" +
    "</section>";
  }

  function centeredScrollPosition(dayLeft, dayWidth, viewportWidth) {
    return dayLeft + (dayWidth / 2) - (viewportWidth / 2);
  }

  function centerToday(host) {
    const scroll = host && host.querySelector ? host.querySelector(".budao-calendar-scroll") : null;
    const today = host && host.querySelector ? host.querySelector(".budao-calendar-day.is-today") : null;

    if (!scroll || !today || !scroll.getBoundingClientRect || !today.getBoundingClientRect) {
      return;
    }

    const scrollRect = scroll.getBoundingClientRect();
    const todayRect = today.getBoundingClientRect();
    const dayLeft = todayRect.left - scrollRect.left + scroll.scrollLeft;

    scroll.scrollLeft = centeredScrollPosition(dayLeft, todayRect.width, scroll.clientWidth);
  }

  function renderCalendar(host, now, schedule, cancellationSchedule) {
    const model = buildCalendarModel(now || new Date(), schedule || baseStepSchedule, cancellationSchedule || {});
    const widthForDays = function (count) {
      return "calc(var(--budao-calendar-flank-week-width, 245px) * " + count + " / 7)";
    };
    const visibleMonths = [
      { month: model.previous, width: widthForDays },
      { month: model.current, width: widthForDays },
      { month: model.next, width: widthForDays }
    ].filter(function (entry) {
      return entry.month.days.length > 0;
    });
    const columns = visibleMonths.map(function (entry) {
      return entry.width(entry.month.days.length);
    }).join(" ");
    const missingPreviousGap = model.previous.days.length === 0 && model.next.days.length > 0;
    const missingNextGap = model.next.days.length === 0 && model.previous.days.length > 0;
    const balanceStyle =
      (missingPreviousGap ? "padding-left:20px;" : "") +
      (missingNextGap ? "padding-right:20px;" : "");

    const scrollMarkup = "<div class=\"budao-calendar-scroll\">" +
      "<span class=\"budao-calendar-spacer\" aria-hidden=\"true\"></span>" +
      "<div class=\"budao-calendar-strip\" style=\"grid-template-columns:" + columns + ";" + balanceStyle + "\">" +
        visibleMonths.map(function (entry) { return renderMonth(entry.month); }).join("") +
      "</div>" +
      "<span class=\"budao-calendar-spacer\" aria-hidden=\"true\"></span>" +
    "</div>";
    // Preserve the legend and its keyboard focus when the live calendar refreshes.
    const previousScroll = host.querySelector(".budao-calendar-scroll");
    if (previousScroll) previousScroll.outerHTML = scrollMarkup;
    else host.innerHTML = scrollMarkup + renderLegend();
    if (host.dispatchEvent) host.dispatchEvent(new Event("calendar-render"));
    syncLegend(host);
    centerToday(host);
    return model;
  }

  // Temporary calendar-to-card focus. Never destroy/recreate cards, because
  // QR, invitation, countdown and cancellation handlers own those elements.
  function installRouteFocus(host) {
    if (!host || !document.getElementById("routeGrid")) return;
    let currentKey = "";
    const state = stateForLegend(host);

    function clear() {
      if (!currentKey) return;
      currentKey = "";
      if (typeof window.BudaoCalendarFocus === "function") window.BudaoCalendarFocus(null, null);
    }

    function show(mark, explicit) {
      if (!mark) return clear();
      const date = mark.dataset.routeDate;
      const type = mark.dataset.routeType;
      // Original desktop hover remains historical-only. A deliberate click
      // or tap may also open a future activity, without changing the timeline.
      if (!date || (!explicit && date >= dateKey(new Date()))) return clear();
      const key = date + "|" + type;
      if (currentKey === key) return;
      currentKey = key;
      if (typeof window.BudaoCalendarFocus === "function") window.BudaoCalendarFocus(date, type);
    }

    function updatePressed() {
      host.querySelectorAll("[data-route-date]").forEach(function (mark) {
        const key = mark.dataset.routeDate + "|" + mark.dataset.routeType;
        mark.setAttribute("aria-pressed", String(key === state.pinnedKey));
      });
    }

    function unpin() {
      state.pinnedKey = "";
      updatePressed();
      clear();
    }

    host.addEventListener("pointerover", function (event) {
      if (state.pinnedKey || event.pointerType === "touch") return;
      const mark = event.target.closest("[data-route-date]");
      if (mark && host.contains(mark)) show(mark, false);
    });
    host.addEventListener("pointerout", function (event) {
      if (state.pinnedKey || event.pointerType === "touch") return;
      const mark = event.target.closest("[data-route-date]");
      if (mark && !mark.contains(event.relatedTarget)) clear();
    });
    host.addEventListener("pointerleave", function () { if (!state.pinnedKey) clear(); });
    host.addEventListener("click", function (event) {
      const mark = event.target.closest("[data-route-date]");
      if (!mark || !host.contains(mark)) return;
      const key = mark.dataset.routeDate + "|" + mark.dataset.routeType;
      if (state.pinnedKey === key) return unpin();
      state.pinnedKey = key;
      updatePressed();
      show(mark, true);
    });
    host.addEventListener("keydown", function (event) {
      if (event.key === "Escape") unpin();
    });
  }

  function loadJson(url) {
    if (typeof fetch !== "function") {
      return Promise.resolve([]);
    }

    return fetch(url, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin"
    }).then(function (response) {
      if (!response.ok) return [];
      return response.json().catch(function () { return []; });
    }).then(function (value) {
      return Array.isArray(value) ? value : [];
    }).catch(function () {
      return [];
    });
  }

  // Both the calendar and the route cards consume a single live response.
  function loadPublishedRoutes() {
    const browser = typeof window !== "undefined" ? window : null;
    if (browser && browser.BudaoPublishedRoutesPromise) {
      return browser.BudaoPublishedRoutesPromise;
    }
    const request = loadJson("/api/routes?calendar=" + Date.now());
    if (browser) browser.BudaoPublishedRoutesPromise = request;
    return request;
  }

  function sameSchedule(left, right) {
    return JSON.stringify(left || {}) === JSON.stringify(right || {});
  }

  function hasScheduleEntries(schedule) {
    return Object.keys(schedule || {}).some(function (date) {
      return Array.isArray(schedule[date]) && schedule[date].length > 0;
    });
  }

  function refreshPublishedSteps(host, now) {
    if (!host || typeof fetch !== "function") {
      return Promise.resolve(null);
    }

    return Promise.all([
      loadJson("/calendar-events.json?ts=" + Date.now()),
      loadPublishedRoutes()
    ]).then(function (sources) {
      const schedule = mergeStepSchedule(baseStepSchedule, sources[0], sources[1]);
      const cancellationSchedule = mergeCancellationSchedule(sources[0], sources[1]);
      if (sameSchedule(schedule, baseStepSchedule) && !hasScheduleEntries(cancellationSchedule)) {
        return buildCalendarModel(now || new Date(), schedule, cancellationSchedule);
      }
      return renderCalendar(host, now || new Date(), schedule, cancellationSchedule);
    }).catch(function () {
      return null;
    });
  }

  function mount(host, now) {
    const mountedAt = now || new Date();
    const model = renderCalendar(host, mountedAt, baseStepSchedule, {});
    refreshPublishedSteps(host, mountedAt);
    installRouteFocus(host);
    installLegend(host);
    return model;
  }

  function prioritizeRouteStatesForMobile(states) {
    // The base card order is oldest -> newest. Mobile brings upcoming walks
    // forward and places completed routes at the bottom (newest past first).
    // Pending/undated routes are placed between future and completed events.
    function group(state) {
      if (state === "ended") return 2;
      if (state === "pending") return 1;
      return 0; // countdown or started
    }
    return (Array.isArray(states) ? states : [])
      .map(function (state, index) {
        return { index, group: group(state) };
      })
      .sort(function (left, right) {
        if (left.group !== right.group) return left.group - right.group;
        if (left.group === 2) return right.index - left.index;
        return left.index - right.index;
      })
      .map(function (item) {
        return item.index;
      });
  }

  function routeStateFromCard(card) {
    const countdown = card && card.querySelector ? card.querySelector(".route-countdown") : null;
    const text = countdown ? String(countdown.textContent || "").trim() : "";

    if (text === "已完成此程" || text === "本次步道已取消") return "ended";
    if (text === "正在同行") return "started";
    if (text === "等待安放") return "pending";
    return "countdown";
  }

  function isMobilePortrait(root) {
    if (!root) return false;

    if (typeof root.matchMedia === "function") {
      return root.matchMedia("(max-width: 760px) and (orientation: portrait)").matches;
    }

    return Number(root.innerWidth || 0) <= 760 && Number(root.innerHeight || 0) >= Number(root.innerWidth || 0);
  }

  function rememberRouteCardOrder(cards) {
    cards.forEach(function (card, index) {
      if (!card || !card.dataset) return;
      if (card.dataset.budaoBaseOrder === undefined) {
        card.dataset.budaoBaseOrder = String(index);
      }
    });
  }

  function applyMobileRouteOrder(grid, root) {
    if (!grid || !grid.children) return;

    const cards = Array.prototype.slice.call(grid.children).filter(function (card) {
      return card && card.classList && card.classList.contains("route-card");
    });

    if (!cards.length) return;

    rememberRouteCardOrder(cards);

    // Always derive mobile positions from the same canonical desktop order.
    // Reordering an already reordered list can flip completed cards repeatedly
    // and create a new MutationObserver feedback loop.
    const canonicalCards = cards.slice().sort(function (left, right) {
      return Number(left.dataset.budaoBaseOrder || 0) - Number(right.dataset.budaoBaseOrder || 0);
    });
    let orderedCards;

    if (isMobilePortrait(root)) {
      const states = canonicalCards.map(routeStateFromCard);
      const positions = prioritizeRouteStatesForMobile(states);
      orderedCards = positions.map(function (position) {
        return canonicalCards[position];
      });
    } else {
      orderedCards = canonicalCards;
    }

    const changed = orderedCards.some(function (card, index) {
      return grid.children[index] !== card;
    });

    if (!changed) return;

    orderedCards.forEach(function (card) {
      grid.appendChild(card);
    });
  }

  function mountMobileRouteOrdering(grid, root) {
    if (!grid || !root) return null;

    let scheduled = false;
    const schedule = function () {
      if (scheduled) return;
      scheduled = true;
      Promise.resolve().then(function () {
        scheduled = false;
        applyMobileRouteOrder(grid, root);
      });
    };

    const Observer = root.MutationObserver;
    const observer = typeof Observer === "function" ? new Observer(schedule) : null;

    if (observer) {
      observer.observe(grid, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }

    if (typeof root.addEventListener === "function") {
      root.addEventListener("resize", schedule);
      root.addEventListener("orientationchange", schedule);
    }

    schedule();
    return observer;
  }

  return {
    buildCalendarModel,
    mergeStepSchedule,
    mergeCancellationSchedule,
    centeredScrollPosition,
    centerToday,
    refreshPublishedSteps,
    mount,
    prioritizeRouteStatesForMobile,
    applyMobileRouteOrder,
    mountMobileRouteOrdering
  };
}));
