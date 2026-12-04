"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file.replace(/^\//, "")));
const html = read("yhzd.html");
const script = read("campfire.js");
const css = read("campfire.css");
const archive = JSON.parse(read("data/campfire-archive.json"));

test("营火之地主体只展示步道照片、评论与回顾", () => {
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<main id="camp-main"/);
  assert.match(html, /<h1>营火/);
  for (const id of ["camp-gallery", "camp-voices", "camp-history", "camp-contribute"]) {
    assert.match(html, new RegExp('id="' + id + '"'), id);
  }
  assert.match(html, /沿途影像/);
  assert.match(html, /走过的人，这样说/);
  assert.match(html, /时光里的步道/);
  assert.match(html, /只珍藏步道的故事/);
  const main = html.split("<main")[1]?.split("</main>")[0] || "";
  assert.doesNotMatch(main, /房角石|天使之家|安然期颐|牧场|童行|外部公益机构/);
  assert.ok(exists("/test.html"));
  assert.match(html, /<dialog id="camp-lightbox"/);
  assert.match(html, /aria-live="polite"/);
});

test("同行者的活动留言完整并且不虚构评论归属", () => {
  assert.equal(archive.version, 2);
  assert.equal(archive.quotes.length, 38);
  assert.equal(new Set(archive.quotes).size, archive.quotes.length);
  assert.ok(archive.quotes.every((q) => typeof q === "string" && q.trim().length > 0));
  assert.match(archive.quotes.join("\n"), /Grateful for this\./);
  assert.match(archive.quotes.join("\n"), /我相信人与人的每一次相遇都是奇迹/);
  assert.ok(archive.featuredQuoteIndexes.every((i) => Number.isInteger(i) && i >= 0 && i < archive.quotes.length));
  assert.equal(new Set(archive.featuredQuoteIndexes).size, archive.featuredQuoteIndexes.length);
  assert.ok(Array.isArray(archive.albums));
  const march = archive.albums.find((album) => album.id === "261031");
  assert.ok(march, "261031 活动应有相册记录");
  assert.equal(march.date, "2026-10-31");
  assert.equal(march.title, "鹿皮关·领袖行军");
  assert.equal(march.published, true);
  assert.equal(march.photos.length, 10);
  assert.ok(march.photos.every((photo) => photo.approved === true && photo.alt && photo.caption));
  for (const [i, photo] of march.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/261031/261031-${String(i + 1).padStart(2, "0")}.jpg`);
    assert.ok(exists(photo.src), `261031 photo ${i + 1} must exist in the repo`);
  }
  const autumn = archive.albums.find((album) => album.id === "261024");
  assert.ok(autumn, "261024 浅山赏秋应有相册");
  assert.equal(autumn.date, "2026-10-24");
  assert.equal(autumn.title, "浅山赏秋");
  assert.equal(autumn.published, true);
  assert.equal(autumn.photos.length, 2);
  assert.ok(autumn.photos.every((photo) => photo.approved === true && photo.alt && photo.caption));
  for (const [i, photo] of autumn.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/261024/261024-${String(i + 1).padStart(2, "0")}.jpg`);
    assert.ok(exists(photo.src), `261024 photo ${i + 1} must exist in the repo`);
  }
  const mountain = archive.albums.find((album) => album.id === "261010");
  assert.ok(mountain, "261010 蟒山·国度·同行应有相册");
  assert.equal(mountain.date, "2026-10-10");
  assert.equal(mountain.title, "蟒山·国度·同行");
  assert.equal(mountain.published, true);
  assert.equal(mountain.photos.length, 6);
  assert.ok(mountain.photos.every((photo) => photo.approved === true && photo.alt && photo.caption));
  for (const [i, photo] of mountain.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/261010/261010-${String(i + 1).padStart(2, "0")}.jpg`);
    assert.ok(exists(photo.src), `261010 photo ${i + 1} must exist in the repo`);
  }
  const baodi = archive.albums.find((album) => album.id === "261003");
  assert.ok(baodi, "261003 麦浪之约应有相册");
  assert.equal(baodi.date, "2026-10-03");
  assert.equal(baodi.title, "天津·宝坻·麦浪之约");
  assert.equal(baodi.published, true);
  assert.equal(baodi.photos.length, 4, "两张餐食照片只保留一张");
  assert.ok(baodi.photos.every((photo) => photo.approved === true && photo.alt && photo.caption));
  for (const [i, photo] of baodi.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/261003/261003-${String(i + 1).padStart(2, "0")}.jpg`);
    assert.ok(exists(photo.src), `261003 photo ${i + 1} must exist in the repo`);
  }
  assert.equal(baodi.photos.filter((photo) => photo.alt.includes("螃蟹")).length, 1, "只保留一张餐食特写");
  assert.ok(baodi.photos.every((photo) => !/窗边|窗外/.test(photo.alt)), "舍弃窗边人物的餐食全景");
  const gucheng = archive.albums.find((album) => album.id === "260816");
  assert.ok(gucheng, "260816 故城记忆应有相册");
  assert.equal(gucheng.date, "2026-08-16");
  assert.equal(gucheng.title, "故城记忆");
  assert.equal(gucheng.published, true);
  assert.equal(gucheng.photos.length, 12);
  for (const [i, photo] of gucheng.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/260816/260816-${String(i + 1).padStart(2, "0")}.webp`);
    assert.equal(photo.approved, true);
    assert.ok(photo.alt && photo.caption, "每张现场照片应有客观描述和图注");
    assert.ok(exists(photo.src), `260816 photo ${i + 1} must exist in the repo`);
  }
  const publishedPhotoCount = archive.albums
    .filter((album) => album.published)
    .reduce((n, a) => n + a.photos.length, 0);
  assert.ok(publishedPhotoCount >= 34, "原有22张现场照片和260816的12张照片均应保留");
  for (const album of archive.albums) {
    if (!album.published) continue;
    assert.ok(album.photos.some((photo) => photo.approved && exists(photo.src)), "Published albums need a real approved photo");
  }
});

test("画廊明确区分现场照片与往期封面，没有错误宣传", () => {
  assert.match(script, /item\.approved !== true/);
  assert.match(script, /album\.published !== true/);
  assert.match(script, /\/route-history\.json/);
  assert.match(script, /\/routes\.json/);
  assert.match(script, /route\.image/);
  assert.match(script, /item\.status === "cancelled"/);
  assert.match(script, /路线封面|线路封面/);
  assert.match(script, /"moment"/);
  assert.match(script, /"cover"/);
  assert.match(script, /replaceChildren/);
  assert.match(script, /textContent/);
  assert.doesNotMatch(script, /innerHTML\s*=/);
  assert.doesNotMatch(script, /\/api\/(?:publish|submit|prayer)/);
  assert.match(html, /线路封面不等同于当天活动实拍/);
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test("引导链接仅是步道日历与分享历史照片的联系入口", () => {
  for (const target of ["campfire.js", "campfire.css", "data/campfire-archive.json"]) assert.ok(exists(target));
  assert.match(html, /mailto:hello@budao\.org/);
  assert.match(html, /照片与留言须经本人或相关权利人同意/);
});

test("现场照片发布后获得永久水印，线路封面保持原图", () => {
  assert.match(script, /campfire-watermarked/);
  assert.match(script, /item\.kind === "moment"/);
  assert.match(script, /setCampfirePhoto\(img, item, shot\)/);
  assert.match(script, /setCampfirePhoto\(image, item, wrapper\)/);
  assert.match(script, /setCampfirePhoto\(image, item, image\.parentElement\)/);
  assert.match(css, /camp-watermark-fallback/);
  assert.match(html, /camp-lightbox-image-wrap/);
  const processor = read("scripts/campfire-watermark.py");
  assert.match(processor, /album\.get\("published"\) is not True/);
  assert.match(processor, /photo\.get\("approved"\) is not True/);
  assert.match(processor, /original = source_root \/ relative/);
  assert.match(processor, /campfire-watermarked/);
  assert.ok(exists("/assets/budao-footprint-watermark.svg"));
  assert.ok(exists("/.github/workflows/campfire-watermark.yml"));
});


test("火光与回响系统坚持匿名无计数、仅对实拍开放及管理员审核", () => {
  const client = read("campfire-interactions.js");
  const backend = read("api/_security/campfire-handler.js");
  const migration = read("db/migrations/20261106_campfire_interactions.sql");
  const apiRouter = read("api/publish-route.js");
  const vercel = JSON.parse(read("vercel.json"));
  const route = vercel.rewrites.find(r => r.source === "/api/campfire");
  assert.equal(route?.destination, "/api/publish-route?service=campfire");
  assert.match(apiRouter, /require\('\.\/_security\/campfire-handler'\)/);

  assert.match(html, /camp-conversation/);
  assert.match(html, /camp-comment-form/);
  assert.match(html, /camp-photo-spark/);
  assert.match(html, /campfire-privacy\.html/);
  assert.match(script, /item\.kind === "moment"/);
  assert.match(script, /campfire:photo-open/);
  assert.match(client, /commentId:c\.id/);
  assert.match(client, /photoId:photo\.image/);
  assert.match(client, /camp-moderation-list/);
  assert.doesNotMatch(client, /\.innerHTML\s*=/);

  assert.match(backend, /guestWritesEnabled/);
  assert.match(backend, /CAMPFIRE_GUEST_WRITES_ENABLED/);
  assert.match(backend, /requireSameOrigin/);
  assert.match(backend, /isSteward/);
  assert.match(backend, /status='APPROVED'/);
  assert.match(backend, /"PENDING"/);
  assert.match(backend, /ON CONFLICT \(visitor_hash,target_kind,target_id\) DO NOTHING/);
  assert.match(backend, /crypto\.createHmac/);
  assert.match(backend, /HttpOnly/);
  assert.match(backend, /SameSite=Lax/);
  assert.doesNotMatch(backend, /x-vercel-ip-(city|latitude|longitude)/i);

  assert.match(migration, /CREATE TABLE IF NOT EXISTS campfire_comments/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS campfire_reactions/);
  assert.match(migration, /UNIQUE\(visitor_hash,target_kind,target_id\)/);
  assert.match(migration, /campfire_moderation_audit/);
  assert.ok(exists("/campfire-privacy.html"));
  assert.ok(exists("/campfire-interactions.js"));
});


test("星火同行把真实活动记忆与私人足迹分开，不公开计数或推断身份", () => {
  const s2s = read("campfire-sparks-to-steps.js");
  const api = read("api/_security/campfire-handler.js");
  const privacy = read("campfire-privacy.html");
  assert.match(html, /id="camp-sparks-to-steps"/);
  assert.match(html, /id="camp-footprints-panel"/);
  assert.match(html, /id="camp-album-memories"/);
  assert.match(html, /id="camp-share-memory"/);
  assert.match(html, /id="camp-walk-again-link"/);
  assert.match(html, /campfire-sparks-to-steps\.js/);
  assert.match(script, /albumId:string\(album\.id,80\)/);
  assert.match(script, /new URLSearchParams\(window\.location\.search\)\.get\("photo"\)/);
  assert.match(script, /item\.kind === "moment" && item\.image === photoId/);
  assert.match(api, /async function albumMemories/);
  assert.match(api, /status='APPROVED'/);
  assert.match(api, /photos\.get\(row\.photoId\)===albumId/);
  assert.match(api, /view"\)==="memories"/);
  assert.match(s2s, /window\.localStorage/);
  assert.match(s2s, /readSaved\(\)/);
  assert.match(s2s, /writeSaved\(\[\]\)/);
  assert.match(s2s, /navigator\.share/);
  assert.match(s2s, /new URL\("\/yhzd\.html"/);
  assert.match(s2s, /\/test\.html/);
  assert.doesNotMatch(s2s, /navigator\.geolocation|FingerprintJS|document\.cookie|innerHTML\s*=/i);
  assert.match(privacy, /不上传到服务器/);
  assert.match(css, /camp-s2s-three/);
  assert.match(css, /camp-album-memory/);
});


test("首屏每次进入展示不同同行的高分照片，二次点击进入对应影集", () => {
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.equal(quality.version, 1);
  assert.ok(quality.scores && typeof quality.scores === "object");
  const approved = archive.albums
    .filter((album) => album.published === true)
    .flatMap((album) => album.photos.filter((photo) => photo.approved === true));
  assert.ok(approved.length >= 3);
  for (const photo of approved) {
    assert.ok(Number.isInteger(quality.scores[photo.src]), "missing quality score: " + photo.src);
    assert.ok(quality.scores[photo.src] >= 0 && quality.scores[photo.src] <= 100);
  }
  const processor = read("scripts/campfire-watermark.py");
  const workflow = read(".github/workflows/campfire-watermark.yml");
  assert.match(processor, /hero_quality_score/);
  assert.match(processor, /ImageChops\.difference/);
  assert.match(processor, /campfire-hero-quality\.json/);
  assert.match(workflow, /git add -A campfire-watermarked\/ data\/campfire-hero-quality\.json/);

  assert.match(script, /function selectHeroPhotos\(\)/);
  assert.match(script, /item\.kind !== "moment" \|\| item\.heroEligible === false/);
  assert.match(script, /function heroPhotoScore\(item\)/);
  assert.match(script, /data\/campfire-hero-quality\.json/);
  assert.match(script, /previousHeroSelection/);
  assert.match(script, /window\.sessionStorage/);
  assert.match(script, /event\.persisted/);
  assert.match(script, /if \(armedIndex === index\)/);
  assert.match(script, /shot\.addEventListener\("click", activate\)/);
  assert.match(script, /scrollToHeroAlbum\(item\)/);
  assert.match(script, /setGalleryFilter\("moment"\)/);
  assert.match(script, /heading\.scrollIntoView/);
  assert.match(script, /heading\.dataset\.albumKey/);
  assert.match(css, /\.camp-album-heading/);
  assert.match(css, /\.camp-photo-card:nth-of-type/);
  assert.match(html, /再次点击进入对应影集/);
});


test("二次点击后的丝滑下卷拥有减速阻尼，并尊重用户的操作", () => {
  assert.match(script, /function glideToAlbum\(heading, reducedMotion\)/);
  assert.ok(script.includes("function dampedScrollProgress(value)"));
  assert.ok(script.includes("const launchEnd = 0.16;"));
  assert.ok(script.includes("const brakeStart = 0.38;"));
  assert.ok(script.includes("const ease = dampedScrollProgress(t)"));
  assert.match(script, /requestAnimationFrame\(tick\)/);
  assert.match(script, /heading\.getBoundingClientRect\(\)\.top/);
  assert.match(script, /getComputedStyle\(heading\)\.scrollMarginTop/);
  assert.ok(script.includes("window.scrollTo(0, nextY)"));
  assert.match(script, /window\.addEventListener\("wheel", cancel/);
  assert.match(script, /window\.addEventListener\("touchstart", cancel/);
  assert.match(script, /window\.addEventListener\("keydown", cancel/);
  assert.match(script, /html\.style\.scrollBehavior = oldScrollBehavior/);
  assert.match(script, /glideToAlbum\(heading, prefersReducedMotion\)/);
  assert.match(script, /if \(reducedMotion \|\| typeof window\.requestAnimationFrame !== "function"\)/);
});


test("较长阻尼区间持续减速并且精确停靠，无反弹或突跳", () => {
  const source = script.match(/  function dampedScrollProgress\(value\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(source, "damping helper must exist");
  const ease = new Function("return " + source.trim())();
  const near = (a,b,tol=0.001) => assert.ok(Math.abs(a-b) < tol, a + " ≠ " + b);
  near(ease(0), 0, 1e-10);
  near(ease(1), 1, 1e-10);
  for (let i=1; i<=1000; i++) {
    const before = ease((i-1)/1000);
    const after = ease(i/1000);
    assert.ok(after >= before - 1e-10 && after <= 1 + 1e-10,
      "movement must be monotone with no overshoot");
  }
  // The last quarter should still move visibly: not become nearly static.
  assert.ok(1 - ease(0.75) > 0.09);
  assert.ok(1 - ease(0.75) < 0.15);
  // A C1-continuous velocity curve avoids a noticeable kick at phase changes.
  const delta=0.00001;
  for (const point of [0.16,0.38]) {
    const left=(ease(point)-ease(point-delta))/delta;
    const right=(ease(point+delta)-ease(point))/delta;
    assert.ok(Math.abs(left-right) < 0.001, "velocity jumps at " + point);
  }
  assert.ok(script.includes("Math.min(1750, Math.max(950, 720 + Math.abs(distance) * 0.16))"));
  assert.ok(script.includes("Math.abs(nextY - lastPaintedY) >= 0.45"));
  assert.ok(script.includes('document.addEventListener("visibilitychange", onVisibilityChange)'));
  assert.ok(script.includes('document.removeEventListener("visibilitychange", onVisibilityChange)'));
});


test("星火同行第二阶段保留匿名访客、双向同意信箱与清除联系通道", () => {
  const phase2=read("campfire-phase2.js");
  const server=read("api/_security/campfire-phase2.js");
  const privacy=read("campfire-privacy.html");
  const migrator=read("scripts/campfire-production-migrate.js");
  assert.match(html,/campfire-phase2\.js/);
  for(const id of ["camp-inbox","camp-inbox-notices","camp-inbox-connections",
    "camp-invite-dialog","camp-invite-consent","camp-invite-body"])
    assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(css,/camp-inbox/);
  assert.match(css,/camp-p2-letter/);
  assert.match(phase2,/CampfirePhase2/);
  assert.match(phase2,/action:"invite"/);
  assert.match(phase2,/action:"respond"/);
  assert.match(phase2,/action:"closeConnection"/);
  assert.match(phase2,/action:"letter"/);
  assert.match(phase2,/action:"reportLetter"/);
  assert.match(phase2,/replaceChildren/);
  assert.doesNotMatch(phase2,/innerHTML\s*=/);
  assert.match(server,/own_approved_memory_required/);
  assert.match(server,/sender_hash=\$1/);
  assert.match(server,/recipient_hash=\$2/);
  assert.match(server,/notifyReply/);
  assert.match(server,/moderateReport/);
  assert.match(migrator,/20261120_campfire_phase2\.sql/);
  assert.match(privacy,/双方/);
  assert.match(privacy,/端到端加密/);
  assert.doesNotMatch(phase2,/navigator\.geolocation|fingerprint|document\.cookie/i);
});


test("温榆秘境竖幅完整构图：画廊与首屏均不做横向硬裁切", () => {
  const album = archive.albums.find((item) => item.id === "261108");
  assert.ok(album && album.published, "温榆秘境必须为已经发布的真实影集");
  assert.equal(album.photos.length, 2);
  assert.deepEqual(album.photos.map((item) => item.frameMode), ["uncropped", "uncropped"]);
  assert.deepEqual(album.photos.map((item) => item.frameRatio), ["3/4", "9/16"]);
  assert.ok(album.photos.every((item) => exists(item.src)), "两张完整原片必须保留");

  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(script, /camp-hero-shot--uncropped/);
  assert.match(script, /camp-photo-card--uncropped/);
  assert.match(script, /wrapper\.style\.aspectRatio = item\.frameRatio\.replace/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual \{[^}]*height:\s*auto/s);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,\s*\.camp-hero-shot--uncropped img \{\s*object-fit:\s*contain;/);
  assert.match(css, /@media \(max-width:700px\) \{\s*\.camp-photo-grid \.camp-photo-card--uncropped \{\s*grid-column:\s*1 \/ -1;/);
});


test("温榆晴波新影集九张照片均完整入库且不裁切", () => {
  const album = archive.albums.find((entry) => entry.id === "261121");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published === true);
  assert.equal(album.date, "2026-11-21");
  assert.equal(album.title, "温榆晴波");
  assert.equal(album.photos.length, 9);
  assert.deepEqual(album.photos.map((photo) => photo.frameRatio),
    ["4/3", "4/3", "9/16", "9/16", "4/3", "3/4", "4/3", "9/16", "4/3"]);
  for (const [i, photo] of album.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/261121/261121-${String(i + 1).padStart(2, "0")}.webp`);
    assert.ok(exists(photo.src), "完整的原始照片必须存在：" + photo.src);
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]), "首页选图评分缺失：" + photo.src);
  }
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
});


test("静之湖暖冬半日营十一张实拍全部入库且保持完整构图", () => {
  const album = archive.albums.find((entry) => entry.id === "261114");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published === true);
  assert.equal(album.date, "2026-11-14");
  assert.equal(album.title, "静之湖暖冬半日营");
  assert.equal(album.photos.length, 11);
  assert.deepEqual(album.photos.map((photo) => photo.frameRatio),
    ["4/3", "4/3", "9/16", "3/4", "3/4", "9/16", "9/16", "4/3", "3/4", "3/4", "3/4"]);
  for (const [i, photo] of album.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/261114/261114-${String(i + 1).padStart(2, "0")}.webp`);
    assert.ok(exists(photo.src), "图片原件必须存在：" + photo.src);
    const binary = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(binary.toString("ascii", 0, 4), "RIFF", "image must be WebP");
    assert.equal(binary.toString("ascii", 8, 12), "WEBP", "image must be WebP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]), "missing hero score: " + photo.src);
  }
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("舞彩浅山十张实拍全部入库、原始画幅保留且有技术评分", () => {
  const album = archive.albums.find((entry) => entry.id === "260321");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published === true);
  assert.equal(album.date, "2026-03-21");
  assert.equal(album.title, "舞彩浅山");
  assert.equal(album.photos.length, 10);
  assert.deepEqual(album.photos.map((photo) => photo.frameRatio),
    ["3/4", "16/9", "16/9", "16/9", "16/9", "16/9", "9/16", "4/3", "4/3", "4/3"]);
  for (const [i, photo] of album.photos.entries()) {
    assert.equal(photo.src, `/campfire-photos/260321/260321-${String(i + 1).padStart(2, "0")}.webp`);
    assert.ok(exists(photo.src), "图片原件必须存在：" + photo.src);
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]), "没有技术评分：" + photo.src);
  }
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("二十里长山七张实拍完整保留并拥有首页评分", () => {
  const album = archive.albums.find((item) => item.id === "260328");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published);
  assert.equal(album.title, "二十里长山");
  assert.equal(album.date, "2026-03-28");
  assert.equal(album.photos.length, 7);
  for (const [i, photo] of album.photos.entries()) {
    const imagePath = `/campfire-photos/260328/260328-${String(i + 1).padStart(2, "0")}.webp`;
    assert.equal(photo.src, imagePath);
    assert.ok(exists(photo.src), "must store the original uncut image: " + photo.src);
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.equal(photo.frameRatio, "4/3");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]), "hero quality missing: " + photo.src);
  }
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("鹞子峪勘线11张实拍完整保留、画幅和技术评分正确", () => {
  const album = archive.albums.find((item) => item.id === "260330");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published);
  assert.equal(album.title, "鹞子峪勘线");
  assert.equal(album.date, "2026-03-30");
  assert.equal(album.photos.length, 11);
  assert.deepEqual(album.photos.map(p => p.frameRatio), ["9/16", "16/9", "16/9", "16/9", "9/16", "16/9", "16/9", "16/9", "9/16", "9/16", "16/9"]);
  const index = archive.albums.indexOf(album);
  assert.equal(archive.albums[index + 1].id, "260328");
  for (const [i, photo] of album.photos.entries()) {
    assert.equal(photo.src, "/campfire-photos/260330/260330-" + String(i + 1).padStart(2, "0") + ".webp");
    assert.ok(exists(photo.src));
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]));
  }
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("鹞子峪6张实拍完整保留，并与勘线独立归档", () => {
  const album = archive.albums.find((item) => item.id === "260404");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published);
  assert.equal(album.title, "鹞子峪");
  assert.equal(album.date, "2026-04-04");
  assert.equal(album.photos.length, 6);
  const index = archive.albums.indexOf(album);
  assert.equal(archive.albums[index + 1].id, "260330");
  assert.equal(archive.albums[index + 1].photos.length, 11);
  for (const [i, photo] of album.photos.entries()) {
    assert.equal(photo.src, "/campfire-photos/260404/260404-" + String(i + 1).padStart(2, "0") + ".webp");
    assert.ok(exists(photo.src));
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.equal(photo.frameRatio, "9/16");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]));
  }
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("雁栖西山勘线7张实拍完整保留，含路线图及昆虫特写", () => {
  const album = archive.albums.find((item) => item.id === "260420");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published);
  assert.equal(album.title, "雁栖西山勘线");
  assert.equal(album.date, "2026-04-20");
  assert.equal(album.photos.length, 7);
  assert.deepEqual(album.photos.map(p => p.frameRatio), ["16/9", "16/9", "9/16", "16/9", "16/9", "16/9", "9/16"]);
  const index = archive.albums.indexOf(album);
  assert.ok(index < archive.albums.findIndex(a => a.id === "260404"), "260420 must precede 260404; allow intervening historical albums");
  for (const [i, photo] of album.photos.entries()) {
    assert.equal(photo.src, "/campfire-photos/260420/260420-" + String(i + 1).padStart(2, "0") + ".webp");
    assert.ok(exists(photo.src));
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]));
  }
  assert.match(album.photos[2].alt, /总平面图/);
  assert.match(album.photos[6].alt, /昆虫幼虫/);
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("东华山5张实拍完整保留，与雁栖西山勘线独立归档", () => {
  const album = archive.albums.find(a => a.id === "260411");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published);
  assert.equal(album.title, "东华山");
  assert.equal(album.date, "2026-04-11");
  assert.equal(album.photos.length, 5);
  const i = archive.albums.indexOf(album);
  const yanqiIndex = archive.albums.findIndex(a => a.id === "260420");
  const yaoziyuIndex = archive.albums.findIndex(a => a.id === "260404");
  assert.ok(yanqiIndex >= 0 && yanqiIndex < i && i < yaoziyuIndex);
  assert.equal(archive.albums[yanqiIndex].photos.length, 7);
  for (const [j, photo] of album.photos.entries()) {
    assert.equal(photo.src, "/campfire-photos/260411/260411-" + String(j+1).padStart(2,"0") + ".webp");
    assert.ok(exists(photo.src));
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.equal(photo.frameRatio, "9/16");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]));
  }
  assert.match(script, /frameMode:item\.frameMode === "uncropped"/);
  assert.match(css, /\.camp-photo-grid \.camp-photo-card--uncropped \.camp-photo-visual img,[\s\S]*?object-fit:\s*contain/);
});


test("峪口同行3张实拍完整保留，按活动日期独立归档", () => {
  const album = archive.albums.find(a => a.id === "260418");
  const quality = JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published);
  assert.equal(album.title, "峪口同行");
  assert.equal(album.date, "2026-04-18");
  assert.equal(album.photos.length, 3);
  assert.deepEqual(album.photos.map(p => p.frameRatio), ["9/16", "9/16", "16/9"]);
  const i = archive.albums.indexOf(album);
  assert.ok(archive.albums.findIndex(a => a.id === "260420") < i && i < archive.albums.findIndex(a => a.id === "260411"));
  for (const [j, photo] of album.photos.entries()) {
    assert.equal(photo.src, "/campfire-photos/260418/260418-" + String(j+1).padStart(2,"0") + ".webp");
    assert.ok(exists(photo.src));
    const bytes = fs.readFileSync(path.join(root, photo.src.slice(1)));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal(photo.approved, true);
    assert.equal(photo.frameMode, "uncropped");
    assert.ok(photo.alt && photo.caption);
    assert.ok(Number.isInteger(quality.scores[photo.src]));
  }
});


test("孟良洞勘线13张照片独立归档，不覆盖同日峪口同行", () => {
  const album=archive.albums.find(a=>a.id==="260418-mengliangdong");
  const existing=archive.albums.find(a=>a.id==="260418");
  const quality=JSON.parse(read("data/campfire-hero-quality.json"));
  assert.ok(album && album.published && existing && existing.published);
  assert.equal(album.title,"孟良洞勘线");
  assert.equal(album.date,"2026-04-18");
  assert.equal(album.photos.length,13);
  assert.equal(existing.photos.length,3);
  assert.deepEqual(album.photos.map(p=>p.frameRatio),["9/16","9/16","16/9","16/9","9/16","9/16","16/9","16/9","9/16","16/9","16/9","16/9","9/16"]);
  for (const [j,p] of album.photos.entries()) {
    assert.equal(p.src,"/campfire-photos/260418-mengliangdong/260418-mengliangdong-"+String(j+1).padStart(2,"0")+".webp");
    assert.ok(exists(p.src));
    const bytes=fs.readFileSync(path.join(root,p.src.slice(1)));
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
    assert.equal(p.approved,true);
    assert.equal(p.frameMode,"uncropped");
    assert.ok(Number.isInteger(quality.scores[p.src]));
  }
});

test("dynamic published photographs retain intrinsic frame with or without API metadata", () => {
  const vm=require("node:vm");
  function node(tag) {
    const el={tag,className:"",children:[],style:{},dataset:{},setAttribute(){},addEventListener(){},
      appendChild(child){this.children.push(child);},append(...children){this.children.push(...children);},
      replaceChildren(...children){this.children=children;}};
    el.classList={toggle(name,on){const values=new Set(el.className.split(" ").filter(Boolean));if(on)values.add(name);else values.delete(name);el.className=[...values].join(" ");},remove(){}};
    return el;
  }
  const grid=node("div");
  const ctx={document:{createElement:node,querySelector:s=>s==="#camp-photo-grid"?grid:null},window:{}};
  // Exercise the actual normalizer and gallery renderer without triggering page networking.
  const boundary="  bindEvents();\n";
  assert.ok(script.includes(boundary));
  vm.runInNewContext(script.slice(0,script.lastIndexOf(boundary))+
    "  globalThis.run=(albums)=>{gallery=normalizeAlbums(albums);renderGallery();return gallery;};\n})();",ctx);
  const id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const photos=[
    {src:"/api/tent-media?photo="+id,alt:"Portrait",approved:true},
    {src:"/api/tent-media?photo=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",alt:"Landscape",approved:true,frameMode:"uncropped"},
    {src:"/api/tent-media?photo=cccccccc-cccc-4ccc-8ccc-cccccccccccc",alt:"Square",approved:true},
    {src:"/campfire-photos/fixture/portrait.webp",alt:"Legacy portrait",approved:true,frameMode:"uncropped",frameRatio:"9/16"},
    {src:"/campfire-photos/fixture/landscape.webp",alt:"Legacy editorial",approved:true}
  ];
  const entries=ctx.run([{id,date:"2026-05-23",title:"Fixture",published:true,photos}]);
  assert.deepEqual(Array.from(entries,p=>p.frameMode),["uncropped","uncropped","uncropped","uncropped","standard"]);
  const cards=grid.children.filter(n=>n.tag==="article");
  assert.equal(cards.length,5);
  for(const card of cards.slice(0,3)){
    assert.match(card.className,/camp-photo-card--uncropped/);
    assert.match(card.className,/camp-photo-card--intrinsic/);
    assert.equal(card.children[0].style.aspectRatio,undefined);
  }
  assert.equal(cards[3].children[0].style.aspectRatio,"9 / 16");
  assert.doesNotMatch(cards[3].className,/--intrinsic/);
  assert.doesNotMatch(cards[4].className,/--uncropped/);
  assert.match(css,/\.camp-photo-grid \.camp-photo-card--intrinsic \.camp-photo-visual\s*\{[^}]*height:\s*auto;[^}]*aspect-ratio:\s*auto;/s);
  assert.match(css,/\.camp-photo-grid \.camp-photo-card--intrinsic \.camp-photo-visual img\s*\{[^}]*width:\s*100%;[^}]*height:\s*auto;[^}]*object-fit:\s*contain;/s);
});
