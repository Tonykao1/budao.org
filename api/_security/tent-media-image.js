const sharp = require("sharp");
const crypto = require("node:crypto");
const path = require("node:path");
const {readFile} = require("node:fs/promises");
const limit = 2 * 1024 * 1024;

async function encodeWebp(pipeline) {
  for (const quality of [88,76,62]) {
    const result = await pipeline.clone().webp({quality}).toBuffer({resolveWithObject:true});
    if (result.data.length <= limit) return result;
  }
  throw Error("invalid_image");
}

async function dominantTone(master) {
  const {data} = await sharp(master).flatten({background:"#fff"}).resize(32,32,{fit:"fill"}).removeAlpha().toColourspace("srgb").raw().toBuffer({resolveWithObject:true});
  const counts = new Map();
  for (let i=0;i<data.length;i+=3) {
    const [r,g,b] = data.subarray(i,i+3);
    const max = Math.max(r,g,b), min = Math.min(r,g,b);
    let tone;
    if (max < 65) tone = "暗色";
    else if (max-min < 30) tone = min > 195 ? "浅色" : "灰色";
    else if (g > r*1.1 && g > b*1.1) tone = "绿色";
    else if (b > r*1.1 && b > g*1.05) tone = "蓝色";
    else if (r > b*1.25 && r >= g) tone = "暖色";
    if (tone) counts.set(tone,(counts.get(tone) || 0)+1);
  }
  for (const [tone,count] of counts) if (count > 0.6*data.length/3) return tone;
  return "";
}

async function prepareImage(body) {
  if (typeof body.data !== "string" || body.data.length > 4 * Math.ceil(limit / 3)) throw Error("invalid_image");
  const bytes = Buffer.from(body.data, "base64");
  if (!bytes.length || bytes.length > limit || bytes.toString("base64") !== body.data) throw Error("invalid_image");
  const sha = crypto.createHash("sha256").update(bytes).digest("hex");
  if (body.sha256 !== sha) throw Error("hash_mismatch");
  const input = sharp(bytes, {limitInputPixels: 24000000, failOn: "warning"});
  const meta = await input.metadata();
  if (!["jpeg","png","webp"].includes(meta.format) || (meta.pages || 1) !== 1) throw Error("invalid_image");
  const {data:master, info} = await encodeWebp(input.rotate().resize({width:2400,height:2400,fit:"inside",withoutEnlargement:true}));
  const edge = Math.min(info.width, info.height);
  if (edge < 32 || master.length > limit) throw Error("invalid_image");
  const width = Math.max(8, Math.round(edge * 0.09));
  const height = Math.round(width * 312 / 133);
  const margin = Math.max(2, Math.round(edge * 0.03));
  const left = info.width - width - margin, top = info.height - height - margin;
  const patch = await sharp(master).extract({left,top,width,height}).greyscale().raw().toBuffer();
  const light = patch.reduce((sum, v) => sum + v, 0) / patch.length >= 145;
  const svg = await readFile(path.join(__dirname,"../../assets/budao-footprint-watermark.svg"),"utf8");
  const stamp = await sharp(Buffer.from(svg.replace('fill="black"', 'opacity="0.6" fill="' + (light ? '#151d19' : 'white') + '"'))).resize(width,height).png().toBuffer();
  const {data:display} = await encodeWebp(sharp(master).composite([{input:stamp,left,top}]));
  if (display.length > limit) throw Error("invalid_image");
  const orientation = info.width === info.height ? "方形" : info.width > info.height ? "横幅" : "竖幅";
  return {sha,master,display,orientation,tone:await dominantTone(master)};
}
module.exports = {prepareImage};
