"use strict";
// Verify the public view, not the authenticated moderation response.
(function(root,factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TentMediaVerify = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  // Production never uses session cookies. A protected project preview needs the
  // Vercel access cookie; its public-feed/photo routes still enforce publication.
  function verificationMode(hostname) {
    return /^budao-[a-z0-9-]+-tony-kao-s-projects\.vercel\.app$/i.test(String(hostname||"")) ? "protected-preview" : "anonymous";
  }
  async function get(fetcher,url,mode) {
    let response;
    try {
      response = await fetcher(url,{credentials:mode==="protected-preview"?"same-origin":"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    } catch(error) {
      throw Error((url.includes("feed=published")?"公开相册清单":"公开照片")+"网络请求失败（"+(mode==="protected-preview"?"受保护预览环境":"匿名访问")+"）："+error.message);
    }
    if (!response.ok) throw Error("公开访问失败 (" + response.status + ")");
    return response;
  }
  async function verify(fetcher,albumId,expectedIds,mode="anonymous") {
    if(!["anonymous","protected-preview"].includes(mode)) throw Error("核验模式无效");
    if (!idPattern.test(albumId) || !Array.isArray(expectedIds) || !expectedIds.length ||
        expectedIds.length > 24 || new Set(expectedIds).size !== expectedIds.length ||
        expectedIds.some(id=>!idPattern.test(id))) throw Error("核验参数无效");
    const response = await get(fetcher,"/api/tent-media?feed=published",mode);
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
        const image = await get(fetcher,p.src,mode);
        if ((image.headers.get("content-type") || "").split(";")[0].trim().toLowerCase()!=="image/webp") throw Error("公开照片格式错误");
        const bytes = new Uint8Array(await image.arrayBuffer());
        const ascii = (from,to)=>String.fromCharCode(...bytes.subarray(from,to));
        if (bytes.length<16 || ascii(0,4)!=="RIFF" || ascii(8,12)!=="WEBP" ||
            new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true)+8!==bytes.length) throw Error("公开照片数据不完整");
      }));
    }
    return {id:albumId,verified:photos.length};
  }
  return {verify,verificationMode};
});
