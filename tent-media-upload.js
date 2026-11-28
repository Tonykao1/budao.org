"use strict";
const TentMediaUpload = (() => {
  const wireLimit = 2 * 1024 * 1024;
  async function transportBlob(file) {
    if (file.size > 64 * 1024 * 1024) throw Error("原图超过 64 MiB");
    const format = (file.type || file.name.split(".").pop()).toLowerCase();
    if (!/^(?:image\/)?(?:jpeg|jpg|png|webp|heic|heif)$/.test(format)) throw Error("请选择 JPG、PNG、WebP 或 HEIC 照片");
    const url = URL.createObjectURL(file);
    const img = new Image();
    const canvas = document.createElement("canvas");
    try {
      await new Promise((resolve,reject) => {
        img.onload = resolve;
        img.onerror = () => reject(Error("浏览器无法读取此照片，可从手机相册导出为 JPG 后重试"));
        img.src = url;
      });
      const width = img.naturalWidth, height = img.naturalHeight;
      if (file.size <= wireLimit && width * height <= 24000000 && !/hei[cf]/.test(format)) return file;
      for (const edge of [2400,1920,1440,1080]) {
        const scale = Math.min(1,edge / Math.max(width,height));
        canvas.width = Math.max(1,Math.round(width * scale));
        canvas.height = Math.max(1,Math.round(height * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        const copy = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.84));
        if (copy && copy.size <= wireLimit) return copy;
      }
      throw Error("无法生成上传副本");
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = canvas.height = 1;
    }
  }
  async function payload(file) {
    const blob = await transportBlob(file);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    const parts = [];
    for (let i=0;i<bytes.length;i+=8192) parts.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
    return {data:btoa(parts.join("")),sha256:Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("")};
  }
  return {payload};
})();
