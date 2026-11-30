"use strict";
// Verify the public view, not the authenticated moderation response.
(function(root,factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TentMediaVerify = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  async function get(fetcher,url) {
    const response = await fetcher(url,{credentials:"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error("公开访问失败 (" + response.status + ")");
    return response;
  }
  async function verify(fetcher,albumId,expectedIds) {
    if (!idPattern.test(albumId) || !Array.isArray(expectedIds) || !expectedIds.length ||
        expectedIds.length > 24 || new Set(expectedIds).size !== expectedIds.length ||
        expectedIds.some(id=>!idPattern.test(id))) throw Error("核验参数无效");
    const response = await get(fetcher,"/api/tent-media?feed=published");
    const feed = await response.json();
    const albums = Array.isArray(feed.albums) ? feed.albums.filter(a=>a.id===albumId) : [];
    if (albums.length !== 1 || albums[0].published !== true || !Array.isArray(albums[0].photos)) throw Error("公开相册尚不可见");
    const photos = albums[0].photos;
    if (photos.length !== expectedIds.length ||
        photos.some((p,i)=>p.id!==expectedIds[i] || p.approved!==true || p.src!=="/api/tent-media?photo="+p.id)) {
      throw Error("公开照片清单与审核清单不一致");
    }
    // Check every image, with bounded concurrency to limit bandwidth and memory.
    for (let i=0;i<photos.length;i+=3) {
      await Promise.all(photos.slice(i,i+3).map(async p=>{
        const image = await get(fetcher,p.src);
        if ((image.headers.get("content-type") || "").split(";")[0].trim().toLowerCase()!=="image/webp") throw Error("公开照片格式错误");
        const bytes = new Uint8Array(await image.arrayBuffer());
        const ascii = (from,to)=>String.fromCharCode(...bytes.subarray(from,to));
        if (bytes.length<16 || ascii(0,4)!=="RIFF" || ascii(8,12)!=="WEBP" ||
            new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true)+8!==bytes.length) throw Error("公开照片数据不完整");
      }));
    }
    return {id:albumId,verified:photos.length};
  }
  return {verify};
});
