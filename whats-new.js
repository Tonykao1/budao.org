/* BUDAO What's New — homepage only; dismiss by release ID, not by timer. */
(() => {
  'use strict';
  const STORAGE_KEY = 'budao:whats-new:seen:v1';
  const feedUrl = '/whats-new.json';
  const routeFeedUrl = '/api/routes?scope=news';
  const ROUTE_REFRESH_MS = 30000;
  const ROUTE_HISTORY_CUTOFF = Date.parse('2026-12-03T00:00:00Z');
  const albumFeedUrl = '/data/campfire-archive.json';
  const root = document.createElement('aside');
  root.className = 'budao-news';
  root.setAttribute('aria-label', '步道新事');
  document.body.appendChild(root);
  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function readSeen() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; } }
  function markSeen(ids) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set([...readSeen(),...ids])])); } catch {} }
  let items = [], open = false, archive = false, seen = readSeen();
  let initialized = false, lastRouteRequest = 0, routeInFlight = false;
  let sourceFeed = {items: []}, sourceRoutes = [], sourceAlbums = {albums: []}, sourceMedia = {};
  function isSeen(item) { return seen.includes(item.id) || (item.legacyId && seen.includes(item.legacyId)); }
  function unreadItems() { return items.filter(item => !item.archiveOnly && !isSeen(item)); }

  function routeTimestamp(route) {
    if (!route || !/^\d{4}-\d{2}-\d{2}$/.test(String(route.date || '')) ||
        !/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(route.time || ''))) return NaN;
    const timeZone = String(route.timezone || 'Asia/Shanghai');
    const parts = route.date.split('-').map(Number);
    const clock = route.time.split(':').map(Number);
    const nominal = Date.UTC(parts[0], parts[1] - 1, parts[2], clock[0], clock[1]);
    if (new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).toISOString().slice(0, 10) !== route.date) return NaN;
    try {
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      });
      let result = nominal;
      for (let pass = 0; pass < 3; pass++) {
        const values = Object.fromEntries(formatter.formatToParts(new Date(result))
          .filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
        const represented = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute);
        result += nominal - represented;
      }
      return result;
    } catch { return NaN; }
  }

  function routeDurationMs(route) {
    const duration = String(route.duration || '').trim();
    const hours = duration.match(/(\d+(?:\.\d+)?)\s*(?:小时|小時|hours?|hrs?)/i);
    const minutes = duration.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分鐘|minutes?|mins?)/i);
    if (!hours && !minutes) return 0;
    return ((hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0)) * 60000;
  }

  // A route announcement is a publication event, not a seven-day calendar forecast.
  // createdAt is assigned by the server on first successful publication.
  function routeNews(routes) {
    if (!Array.isArray(routes)) return [];
    const now = Date.now();
    const unique = new Map();
    for (const route of routes) {
      if (!route || route.pending || ['draft','pending','unpublished'].includes(String(route.status || '').toLowerCase()) ||
          typeof route.title !== 'string' || typeof (route.routeId || route.id) !== 'string') continue;
      const startsAt = routeTimestamp(route);
      if (!Number.isFinite(startsAt)) continue;
      const routeId = route.routeId || route.id;
      const publishedAt = Date.parse(route.publishedAt || route.createdAt || '');
      const cancelled = ['cancelled','canceled'].includes(String(route.status || '').toLowerCase());
      const ended = startsAt + routeDurationMs(route) <= now;
      const legacy = !Number.isFinite(publishedAt) || publishedAt < ROUTE_HISTORY_CUTOFF;
      const item = {
        id: 'route:' + routeId,
        legacyId: 'route:' + routeId + ':' + route.date,
        type: 'route',
        publishedAt: Number.isFinite(publishedAt) ? publishedAt : startsAt,
        archiveOnly: legacy && (ended || cancelled),
        title: (cancelled ? '路线已取消 · ' : ended ? '步道发布 · ' : '新路线 · ') + route.title,
        description: route.date.slice(5).replace('-', '月') + '日 ' + route.time + (route.city ? ' · ' + route.city : '') + (cancelled ? ' · 已取消' : ended ? ' · 已结束' : ''),
        url: '/test.html?route=' + encodeURIComponent(routeId),
        icon: '♧'
      };
      const previous = unique.get(routeId);
      if (!previous || item.publishedAt >= previous.publishedAt) unique.set(routeId, item);
    }
    return [...unique.values()].sort((a,b) => b.publishedAt - a.publishedAt || a.id.localeCompare(b.id));
  }

  function albumNews(archiveData) {
    if (!archiveData || !Array.isArray(archiveData.albums)) return [];
    return archiveData.albums.filter(album => album && album.published === true &&
      typeof album.id === 'string' && typeof album.title === 'string' &&
      Array.isArray(album.photos) && album.photos.length > 0 &&
      typeof album.publishedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(album.publishedOn))
      .sort((a,b) => b.publishedOn.localeCompare(a.publishedOn))
      .slice(0, 1).map(album => ({
        id: 'campfire:' + album.id + ':' + album.publishedOn,
        type: 'campfire',
        title: '营火之地 · ' + album.title,
        description: '新影集上线，点击查看',
        url: '/yhzd.html?album=' + encodeURIComponent(album.id),
        thumbnail: album.photos.find(p => p && p.approved === true && typeof p.src === 'string' && (/^\/api\/tent-media\?photo=[0-9a-f-]{36}$/.test(p.src) || /^\/campfire-photos\/[a-zA-Z0-9/_\-.]+$/.test(p.src)))?.src,
        icon: '✧'
      }));
  }

  function applyNews(feed, routes, archiveData) {
    const safeUrl = u => typeof u === 'string' && /^\/(?!\/)[a-zA-Z0-9/_#?&=.%~-]*$/.test(u);
    const staticItems = (Array.isArray(feed.items) ? feed.items : [])
      .filter(x => x && typeof x.id === 'string' && typeof x.title === 'string' &&
        typeof x.description === 'string' && safeUrl(x.url) &&
        (x.type !== 'music' || (typeof x.track === 'string' && x.track.startsWith('music/') &&
          x.track.endsWith('.mp3'))) && x.published === true);
    const music = staticItems.filter(item => item.type === 'music').slice(0, 1);
    const milestones = staticItems.filter(item => item.type === 'milestone');
    const other = staticItems.filter(item => item.type !== 'music' && item.type !== 'milestone');
    const routeItems = routeNews(routes);
    const activeRoutes = routeItems.filter(item => !item.archiveOnly);
    const oldRoutes = routeItems.filter(item => item.archiveOnly);
    const regular = [...music, ...albumNews(archiveData), ...other];
    // Reserve the first slot for the newest route, retaining milestone priority for the rest.
    const next = [...activeRoutes.slice(0,1), ...milestones, ...activeRoutes.slice(1),
      ...regular.slice(0, Math.max(0, 50 - milestones.length)), ...oldRoutes];
    const previousIds = new Set(items.map(item => item.id));
    const changed = JSON.stringify(items) !== JSON.stringify(next);
    items = next;
    seen = readSeen();
    const hasNew = unreadItems().some(item => !previousIds.has(item.id));
    if ((!initialized && unreadItems().length) || (initialized && hasNew && !archive)) {
      open = true;
      root.classList.remove('is-hidden-on-scroll');
    }
    initialized = true;
    // Do not remove the container on an empty or temporarily unavailable feed.
    if (changed || !root.innerHTML) render();
  }
  function render() {
    const unread = unreadItems();
    if (!open) {
      root.innerHTML = '<button class="budao-news__tab" type="button" aria-label="打开步道新事"><span class="budao-news__tab-icon" aria-hidden="true">❧</span><span>步道新事</span>' + (unread.length ? '<span class="budao-news__dot" aria-label="有新内容"></span>' : '') + '</button>';
      root.querySelector('button').addEventListener('click', () => { open = true; archive = false; root.classList.remove('is-hidden-on-scroll'); render(); });
      return;
    }
    const current = items.filter(item => !item.archiveOnly);
    const shown = archive ? items : (unread.length ? unread.slice(0,3) : current.slice(0,3));
    root.innerHTML = '<section class="budao-news__card" aria-label="步道新事"><div class="budao-news__top"><div><div class="budao-news__eyebrow">BUDAO / FIELD NOTES</div><h2 class="budao-news__heading">步道新事 <small>What\'s New</small></h2></div><button class="budao-news__close" type="button" aria-label="关闭便签">×</button></div><div class="budao-news__rule"></div><div class="budao-news__entries">' + shown.map(item => '<a class="budao-news__entry" href="' + escapeHtml(item.url) + '">' + (item.type === 'campfire' && item.thumbnail ? '<img class="budao-news__thumb" src="' + escapeHtml(item.thumbnail) + '" alt="" loading="lazy">' : '<span class="budao-news__entry-icon" aria-hidden="true">' + escapeHtml(item.icon || '✧') + '</span>') + '<span><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.description) + '</span></span></a>').join('') + '</div><div class="budao-news__rule"></div><div class="budao-news__foot"><button class="budao-news__archive" type="button">' + (archive ? '← 返回新事' : '翻看往期记录 →') + '</button><span class="budao-news__mark" aria-hidden="true">♧</span></div></section>';
    root.querySelector('.budao-news__close').addEventListener('click', () => { markSeen(shown.map(x=>x.id)); seen = readSeen(); open = false; render(); });
    root.querySelector('.budao-news__archive').addEventListener('click', () => { archive = !archive; render(); });
    root.querySelectorAll('.budao-news__entry').forEach((a, index) => a.addEventListener('click', (event) => {
      const entry = shown[index];
      markSeen([entry.id]);
      seen = readSeen();
      if (entry.type === 'music' && typeof entry.track === 'string' && typeof window.budaoPlayNewsTrack === 'function') {
        event.preventDefault();
        /* Keep the playback call within the user's direct click activation. */
        const playback = window.budaoPlayNewsTrack(entry.track);
        Promise.resolve(playback).then(found => {
          if (!found) window.location.assign(a.href);
        }).catch(() => window.location.assign(a.href));
        open = false;
        render();
      }
    }));
  }
  let lastScroll = window.scrollY;
  window.addEventListener('scroll', () => {
    if (open) return;
    const current = window.scrollY;
    root.classList.toggle('is-hidden-on-scroll', current > 180 && current > lastScroll + 3);
    lastScroll = current;
  }, {passive:true});
  function applySources() {
    applyNews(sourceFeed, sourceRoutes, {albums:[...(sourceMedia.albums || []), ...(sourceAlbums.albums || [])]});
  }
  async function fetchJson(url) {
    const result = await fetch(url, {cache:'no-store'});
    if (!result.ok) throw new Error('news_source_unavailable');
    return result.json();
  }
  async function refreshRoutes(force = false) {
    if (routeInFlight || (!force && Date.now() - lastRouteRequest < 1000)) return;
    routeInFlight = true;
    lastRouteRequest = Date.now();
    try {
      const routes = await fetchJson(routeFeedUrl);
      if (!Array.isArray(routes)) throw new Error('invalid_route_feed');
      sourceRoutes = routes;
      applySources();
    } catch {
      // Keep the last successful response; retry without erasing the card.
    } finally { routeInFlight = false; }
  }
  // Route updates do not wait for media or static news requests.
  refreshRoutes(true);
  Promise.all([
    fetchJson(feedUrl).then(data => { if (data && Array.isArray(data.items)) sourceFeed = data; }).catch(() => {}),
    fetchJson(albumFeedUrl).then(data => { if (data && Array.isArray(data.albums)) sourceAlbums = data; }).catch(() => {}),
    fetchJson('/api/tent-media?feed=published').then(data => { if (data && Array.isArray(data.albums)) sourceMedia = data; }).catch(() => {})
  ]).then(applySources);
  window.setInterval(() => { if (!document.hidden) refreshRoutes(); }, ROUTE_REFRESH_MS);
  window.addEventListener('focus', () => refreshRoutes());
  window.addEventListener('pageshow', event => { if (event.persisted) refreshRoutes(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshRoutes(); });
})();
