const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');

test('calendar module keeps a symmetric 45-day rolling window around today', () => {
  const calendar = require('../budao-calendar.js');
  const model = calendar.buildCalendarModel(new Date('2026-09-24T12:00:00+08:00'));
  const days = [...model.previous.days, ...model.current.days, ...model.next.days];

  assert.equal(days.length, 45);
  assert.equal(days[0].dateKey, '2026-09-02');
  assert.equal(days.at(-1).dateKey, '2026-10-16');
  assert.equal(days[22].dateKey, '2026-09-24');
  assert.equal(days[22].isToday, true);
  assert.equal(model.previous.days.length, 0);
  assert.equal(model.current.monthIndex, 8); // September
  assert.equal(model.next.days[0].monthIndex, 9); // October
});

test('test page places an empty calendar between hero copy and route slots', () => {
  const html = fs.readFileSync(path.join(root, 'test.html'), 'utf8');
  const heroEnd = html.indexOf('</div>', html.indexOf('class="super-hero"'));
  const calendar = html.indexOf('id="budaoCalendar"');
  const routeGrid = html.indexOf('id="routeGrid"');

  assert.ok(calendar > heroEnd, 'calendar must appear after hero');
  assert.ok(routeGrid > calendar, 'calendar must appear before route slots');
  assert.match(html, /budao-calendar\.css/);
  assert.match(html, /budao-calendar\.js/);
});

test('approved historical September step markers render while Aug 29 remains unmarked', () => {
  const calendar = require('../budao-calendar.js');
  const model = calendar.buildCalendarModel(new Date('2026-09-17T12:00:00+08:00'));
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'budao-calendar.js'), 'utf8');
  const september = Object.fromEntries(model.current.days.map((day) => [day.day, day.steps]));
  const august29 = model.previous.days.find((day) => day.day === 29);
  const markedDays = model.current.days.filter((day) => day.steps && day.steps.length);

  assert.deepEqual(august29.steps, [], 'Aug 29 must remain unmarked for now');
  assert.deepEqual(september[4], ['fellowship']);
  assert.deepEqual(september[5], ['budao', 'pioneer']);
  assert.deepEqual(september[11], ['pioneer']);
  assert.deepEqual(september[12], ['budao']);
  assert.deepEqual(september[13], ['budao']);
  assert.deepEqual(september[19], ['budao']);
  assert.deepEqual(september[20], ['budao']);
  assert.equal(markedDays.length, 7, 'only the seven approved September dates should be marked');
  assert.match(js, /2026-09-04/);
  assert.match(js, /2026-09-05/);
  assert.match(js, /2026-09-11/);
  assert.match(js, /2026-09-12/);
  assert.match(js, /2026-09-13/);
  assert.match(js, /2026-09-19/);
  assert.match(js, /2026-09-20/);
  assert.match(js, /data-count=\\\"/);
  assert.match(css, /\.budao-calendar-step-stack\[data-count="2"\]/, 'Sep 5 must use the reserved two-mark layout');
  assert.match(css, /\.budao-calendar-step-stack\[data-count="3"\]/, 'three-mark layout must remain reserved');
  assert.match(css, /\.budao-calendar-step-stack[\s\S]*position:\s*absolute/, 'marks must use existing calendar whitespace without changing flow');
  assert.match(css, /\.budao-calendar-step-mark--budao[\s\S]*var\(--budao-step-shape\)/, 'Budao must keep the approved step shape');
  assert.match(css, /\.budao-calendar-step-mark--pioneer[\s\S]*#D89A08/i, '先锋 must use approved amber gold');
  assert.match(css, /\.budao-calendar-step-mark--fellowship[\s\S]*#8B56C7/i, '同道 must use approved purple');
  assert.match(css, /--budao-step-shape:\s*url\("data:image\/png;base64/i, 'all step types must derive from the exact approved footprint geometry');
});

test('all step marks share the date centerline and multi-step stacks run vertically', () => {
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');

  assert.match(css, /\.budao-calendar-step-stack\{[\s\S]*left:\s*50%[\s\S]*transform:\s*translateX\(-50%\)/, 'stack center must lock to the date centerline');
  assert.match(css, /\.budao-calendar-step-mark\{[\s\S]*left:\s*50%/, 'every mark must start from the same date centerline');
  assert.match(css, /\.budao-calendar-step-mark\{[\s\S]*margin-left:\s*7px/, 'footprint artwork needs a 7px optical right correction while the date grid stays fixed');
  assert.match(css, /data-count="1"[\s\S]*translateX\(-50%\)/, 'single mark must remain centered');
  assert.match(css, /data-count="2"[\s\S]*nth-child\(1\)[\s\S]*top:\s*0[\s\S]*translateX\(-50%\)[\s\S]*data-count="2"[\s\S]*nth-child\(2\)[\s\S]*top:\s*46px[\s\S]*translateX\(-50%\)/, 'two 40px marks must stack vertically with a 6px clear gap');
  assert.match(css, /data-count="3"[\s\S]*nth-child\(1\)[\s\S]*top:\s*0[\s\S]*translateX\(-50%\)[\s\S]*data-count="3"[\s\S]*nth-child\(2\)[\s\S]*top:\s*8px[\s\S]*translateX\(-50%\)[\s\S]*data-count="3"[\s\S]*nth-child\(3\)[\s\S]*top:\s*16px[\s\S]*translateX\(-50%\)/, 'three marks must use a shallow vertical stagger on one centerline');
  assert.doesNotMatch(css, /data-count="2"[\s\S]*translateX\(calc\(-50%\s*[+-]/, 'two-mark layout must not fan sideways');
});

test('calendar mounts synchronously during parsing instead of after DOMContentLoaded', () => {
  const js = fs.readFileSync(path.join(root, 'budao-calendar.js'), 'utf8');

  assert.doesNotMatch(js, /DOMContentLoaded/, 'calendar must not wait until after first layout to mount');
  assert.match(js, /getElementById\("budaoCalendar"\)/);
  assert.match(js, /api\.mount\(host, new Date\(\)\)/);
});

test('today is centered for desktop and mobile viewport widths', () => {
  const calendar = require('../budao-calendar.js');

  assert.equal(typeof calendar.centeredScrollPosition, 'function');
  assert.equal(calendar.centeredScrollPosition(1200, 40, 1440), 500);
  assert.equal(calendar.centeredScrollPosition(1200, 40, 390), 1025);

  const js = fs.readFileSync(path.join(root, 'budao-calendar.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');

  assert.match(js, /centerToday\(host\)/, 'calendar must center today immediately after mount');
  assert.match(js, /addEventListener\("resize"/, 'calendar must recenter when terminal width changes');
  assert.match(css, /\.budao-calendar-spacer[\s\S]*flex:\s*0\s+0\s+50%/, 'calendar needs side scroll space so today can center even on wide screens');
});

test('all month captions are blank so previous current and next dates share one baseline', () => {
  const calendar = require('../budao-calendar.js');
  const model = calendar.buildCalendarModel(new Date('2026-09-17T12:00:00+08:00'));
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');

  assert.equal(model.previous.label, '');
  assert.equal(model.current.label, '');
  assert.equal(model.next.label, '');
  assert.match(css, /\.budao-calendar-period[\s\S]*min-height:/, 'empty caption row must keep identical vertical space across all month sections');
});

test('today uses a small iridescent downward triangle instead of the word 今', () => {
  const js = fs.readFileSync(path.join(root, 'budao-calendar.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');

  assert.doesNotMatch(js, /budao-calendar-today-word|>今</, 'today must not render the old 今 word marker');
  assert.match(js, /budao-calendar-today-marker/, 'today must render the prism triangle marker');
  assert.match(css, /\.budao-calendar-today-marker[\s\S]*clip-path:\s*polygon\(50%\s+100%,\s*0\s+0,\s*100%\s+0\)/, 'triangle must point downward');
  assert.match(css, /\.budao-calendar-today-marker[\s\S]*linear-gradient/, 'triangle must use an iridescent gradient');
});

test('published camp route receives a visible, correctly dated calendar footprint', () => {
  const calendar = require('../budao-calendar.js');
  const events = JSON.parse(fs.readFileSync(path.join(root, 'calendar-events.json'), 'utf8'));
  const routes = JSON.parse(fs.readFileSync(path.join(root, 'routes.json'), 'utf8'));
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');
  const route = routes.find((item) => item.title === '静之湖暖冬半日营');

  assert.ok(route, 'the published route must remain present');
  assert.equal(route.date, '2026-11-14');
  assert.equal(route.calendarType, 'camp');
  assert.ok(events.some((item) => item.date === route.date && item.type === 'camp'), 'calendar event sync must include camp');
  const schedule = calendar.mergeStepSchedule({}, events, routes);
  const model = calendar.buildCalendarModel(new Date(2026, 10, 10, 12), schedule);
  const day = [...model.previous.days, ...model.current.days, ...model.next.days]
    .find((item) => item.dateKey === route.date);
  assert.ok(day, 'the route date must be inside the current rolling calendar');
  assert.deepEqual(day.steps, ['camp']);

  assert.match(css, /\.budao-calendar-step-mark--camp[\s\S]*?background-image:none;/, 'camp must share the approved footprint mask');
  assert.match(css, /\.budao-calendar-step-mark--camp[\s\S]*?mask-image:var\(--budao-step-shape\)/, 'camp mask must be rendered');
  assert.match(css, /\.budao-calendar-step-mark--camp\{[\s\S]*?background-color:\s*#[0-9a-f]{6}/i, 'camp must have a visible solid footprint color');
});


test('five approved original artwork icons are mapped to the five step types', () => {
  const css = fs.readFileSync(path.join(root, 'budao-calendar.css'), 'utf8');
  const approved = css.slice(css.indexOf('/* Approved 2026-09-17 five-color footprint artwork'));
  const expected = {
    pioneer: 'pioneer-gold.png',
    budao: 'budao-green.png',
    march: 'march-orange.png',
    camp: 'camp-blue.png',
    fellowship: 'fellowship-purple.png'
  };

  assert.match(approved, /-webkit-mask-image:none;/);
  assert.match(approved, /mask-image:none;/);
  assert.match(approved, /background-size:contain;/);
  for (const [type, filename] of Object.entries(expected)) {
    const declaration = '.budao-calendar-step-mark--' + type + '{\n' +
      '    background-image:url("/assets/calendar-steps/' + filename + '");';
    assert.ok(approved.includes(declaration), type + ' must use its approved original artwork');
    const image = fs.readFileSync(path.join(root, 'assets', 'calendar-steps', filename));
    assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a', filename + ' must be a valid PNG');
    assert.equal(image.readUInt32BE(16), 72, filename + ' width');
    assert.equal(image.readUInt32BE(20), 80, filename + ' height');
  }
  const events = JSON.parse(fs.readFileSync(path.join(root, 'calendar-events.json'), 'utf8'));
  assert.ok(events.some(e => e.date === '2026-11-14' && e.type === 'camp'),
    'Jingzhihu half-day camp must remain marked on Nov 14');
});


test('five legend controls highlight marks, restore the timeline and preserve date interaction', async (t) => {
  const calendar = require('../budao-calendar.js');
  const handlers = {};
  const makeNode = (data) => {
    const classes = new Set();
    return {
      dataset: data,
      attrs: {},
      classList: { toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name), contains: name => classes.has(name) },
      setAttribute(name, value) { this.attrs[name] = value; },
      contains(other) { return other === this; },
      matches() { return true; },
      closest(selector) {
        return (selector === '[data-legend-type]' && data.legendType) ||
          (selector === '[data-route-date]' && data.routeDate) ? this : null;
      }
    };
  };
  const types = ['budao','pioneer','march','camp','fellowship'];
  const legend = types.map(legendType => makeNode({legendType}));
  const marks = ['budao','pioneer','fellowship'].map(routeType =>
    makeNode({routeType, routeDate:'2099-12-20'}));
  const status = {textContent:''};
  let renderedMarkup = '';
  let refreshedMarkup = '';
  const scroll = {set outerHTML(value) { refreshedMarkup = value; }};
  const host = {
    set innerHTML(value) { renderedMarkup = value; },
    querySelector(selector) {
      if (selector === '.budao-calendar-legend-status') return status;
      if (selector === '.budao-calendar-scroll' && renderedMarkup) return scroll;
      return null;
    },
    querySelectorAll(selector) { return selector === '[data-route-date]' ? marks : legend; },
    contains(node) { return marks.includes(node) || legend.includes(node); },
    addEventListener(name, handler) { (handlers[name] ||= []).push(handler); }
  };
  const focus = [];
  t.mock.method(globalThis, 'fetch', async () => ({
    ok:true, json:async () => [{date:'2026-12-20',type:'fellowship'}]
  }));
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  globalThis.window = {BudaoCalendarFocus:(...args)=>focus.push(args)};
  globalThis.document = {getElementById:()=>({})};
  t.after(() => {globalThis.window = oldWindow;globalThis.document = oldDocument;});
  const fire = (name, target, extra={}) => (handlers[name] || []).forEach(fn => fn({target,...extra}));
  calendar.mount(host, new Date(2026,11,18,12));
  assert.equal((renderedMarkup.match(/data-legend-type=/g) || []).length,5);
  assert.match(renderedMarkup,/内部邀请/);
  assert.ok(marks.every(mark=>!mark.classList.contains('is-legend-muted')));
  fire('pointerover',legend[1],{pointerType:'mouse'});
  assert.equal(marks[0].classList.contains('is-legend-muted'),true);
  fire('pointerout',legend[1],{pointerType:'mouse',relatedTarget:null});
  assert.ok(marks.every(mark=>!mark.classList.contains('is-legend-muted')));
  fire('click',legend[4]);
  assert.equal(legend[4].attrs['aria-pressed'],'true');
  assert.match(status.textContent,/不开放公开报名/);
  assert.equal(marks[2].classList.contains('is-legend-muted'),false);
  await calendar.refreshPublishedSteps(host,new Date(2026,11,18,12));
  assert.ok(refreshedMarkup.includes('budao-calendar-scroll'));
  assert.equal(legend[4].attrs['aria-pressed'],'true');
  fire('click',legend[4]);
  assert.ok(marks.every(mark=>!mark.classList.contains('is-legend-muted')));
  fire('click',legend[2]);
  assert.match(status.textContent,/暂无此类足迹/);
  fire('keydown',legend[2],{key:'Escape'});
  assert.ok(marks.every(mark=>!mark.classList.contains('is-legend-muted')));
  fire('click',marks[2]);
  assert.deepEqual(focus.at(-1),['2099-12-20','fellowship']);
  assert.equal(marks[2].attrs['aria-pressed'],'true');
  fire('pointerleave',marks[2]);
  assert.equal(marks[2].attrs['aria-pressed'],'true');
  fire('click',marks[2]);
  assert.deepEqual(focus.at(-1),[null,null]);
  assert.equal(marks[2].attrs['aria-pressed'],'false');
});

test('legend is placed under the strip in existing whitespace and reuses original footprint art', () => {
  const css = fs.readFileSync(path.join(root,'budao-calendar.css'),'utf8');
  const js = fs.readFileSync(path.join(root,'budao-calendar.js'),'utf8');
  assert.match(css,/\.budao-calendar-legend\{\s*position:absolute;\s*top:100%/);
  assert.match(css,/margin:-28px 0 88px/);
  assert.match(css,/margin:-12px 0 62px/);
  assert.match(js,/budao-calendar-legend-print budao-calendar-step-mark--/);
  assert.match(css,/\.budao-calendar-step-mark\.is-legend-muted\{opacity:\.22\}/);
});
