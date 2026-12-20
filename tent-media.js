"use strict";
const api = "/api/tent-media";
const statusText = document.querySelector("#status");
const labels = {draft:"草稿",submitted:"待审核",approved:"审核通过",published:"已发布",withdrawn:"已撤回"};
function element(tag,text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
async function request(body,query="") {
  const response = await fetch(api+query,body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)} : {cache:"no-store",signal:AbortSignal.timeout(15000)});
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(({unauthorized:"请先登录帐篷。",revision_conflict:"相册已有更新，请核对后重试。",duplicate_photo:"相册中已有相同照片，请核对后移除重复项。",media_unconfigured:"媒体数据库尚未配置。",invalid_image:"图片处理失败，请重新导出照片后再试。",photo_quota:"每本相册最多 24 张。"}[data.reason]) || data.reason || "请求失败"),{reason:data.reason,status:response.status});
  return data;
}
function publicAlbumUrl(albumId) {
  return "/yhzd.html?album=" + encodeURIComponent(albumId);
}
let busy = false;
let pendingAlbum = null;
async function checkPublished(album) {
  const mode=TentMediaVerify.verificationMode(window.location.hostname);
  const label=mode==="protected-preview"?"预览发布核验":"匿名公开核验";
  statusText.textContent = "正在进行"+label+"：相册及全部照片…";
  const result = await TentMediaVerify.verify(fetch.bind(window),album.id,album.photos.map(photo=>photo.id),mode);
  statusText.textContent = label+"通过：" + result.verified + " 张照片";
  return result;
}
async function change(body,form,album) {
  if (busy || pendingAlbum) { statusText.textContent = "请先完成或退出本次照片上传"; return; }
  busy = true;
  statusText.textContent = "正在保存…";
  try {
    const saved = await request(body);
    if (["publish","append_approved"].includes(body.action) && saved.state === "published" && saved.id === (body.target || body.album)) {
      try {
        await checkPublished(album);
        window.location.assign(publicAlbumUrl(saved.id));
      } catch (error) {
        await load().catch(()=>{});
        statusText.textContent = "相册已发布，但公开核验未通过：" + error.message + "。请使用重新核验按钮，不要重复发布。";
      }
      return;
    }
    form?.reset();
    await load();
    statusText.textContent = body.action==="purge_expired_relay" ? "已清理 "+saved.purged+" 张过期暂存照片" : "已保存";
  } catch (error) {
    statusText.textContent = error.message;
    await load().catch(()=>{});
  } finally { busy = false; }
}
async function load() {
  const {albums,steward} = await request();
  document.querySelector("main").hidden = false;
  const root = document.querySelector("#albums");
  root.replaceChildren();
  if(steward){
    const relay=element("section","");
    relay.append(element("h2","私有中转入库"));
    root.append(relay);
    try{
      const {batches,expired}=await request(null,"?relay=pending");
      if(expired?.photos>0){
        const purge=element("button","清理过期暂存照片（"+expired.photos+" 张）");
        purge.type="button";
        purge.onclick=()=>{
          if(busy||pendingAlbum)return;
          if(!confirm("仅清理已过期、尚未导入的数据库暂存照片，不影响正式相册或 Google Drive 中转文件。确认清理？"))return;
          change({action:"purge_expired_relay",confirm:true});
        };
        relay.append(purge);
      }
      if(!batches.length)relay.append(element("p","暂无待导入相册"));
      for(const batch of batches){
        const row=element("article","");
        row.append(element("span",batch.title+" · "+batch.date+" · "+batch.received+"/"+batch.expected+" 张"));
        if(batch.album){row.append(element("span","已导入"));relay.append(row);continue;}
        const form=document.createElement("form");
        const label=element("label",""), check=document.createElement("input");
        check.type="checkbox";check.required=true;
        label.append(check,element("span","确认已取得照片公开展示授权，涉及未成年人时已获监护人同意"));
        const button=element("button",batch.title.endsWith("【增补】")?"导入为增补草稿":"导入为私有草稿");
        button.disabled=batch.received!==batch.expected;
        form.append(label,button);
        form.onsubmit=event=>{
          event.preventDefault();
          if(busy||pendingAlbum||!check.checked)return;
          change({action:"import_relay",batch:batch.id,consent:true},form);
        };
        row.append(form);relay.append(row);
      }
    }catch(error){relay.append(element("p","中转暂存区暂不可用，原有媒体管理不受影响。"));}
  }
  for (const album of albums) {
    const supplement = album.title.endsWith("【增补】");
    if (supplement && album.state==="withdrawn" && !album.photos.length) continue;
    const targets = supplement ? albums.filter(a=>a.state==="published" &&
      a.title+"【增补】"===album.title && a.location===album.location && a.date===album.date) : [];
    const box = element("section","");
    root.append(box);
    box.append(element("h2",album.title),element("p",[album.date,album.location,labels[album.state]].join(" · ")));
    if (supplement) box.append(element("p","仅审核本批新增照片。合并前，原相册照常展示。"));
    let batchPending = false;
    function button(parent,text,action,extra={}) {
      const btn = element("button",text);
      btn.onclick = () => {
        if (busy || pendingAlbum || batchPending) { statusText.textContent = "请先完成或退出本次照片上传"; return; }
        if (["withdraw","remove","publish","return_supplement"].includes(action) && !confirm("确认"+text+"？")) return;
        change({album:album.id,revision:album.revision,action,...extra},undefined,album);
      };
      parent.append(btn);
    }
    for (const photo of album.photos) {
      const row = element("article","");
      const img = document.createElement("img");
      img.src = api+"?preview="+photo.id;
      img.alt = photo.alt;
      img.loading = "lazy";
      row.append(img,element("span",photo.alt));
      if (photo.caption && photo.caption!==photo.alt) row.append(element("span",photo.caption));
      if (album.mine && album.state==="draft") {
        const editor = document.createElement("details");
        editor.append(element("summary","修订照片说明"));
        const form = document.createElement("form");
        const fields = {};
        for(const [key,label,max] of [["alt","客观图像描述",150],["caption","公开图注",180]]) {
          const wrap=element("label",label), input=document.createElement("textarea");
          input.maxLength=max; input.required=true; input.value=photo[key]||photo.alt;
          wrap.append(input); form.append(wrap); fields[key]=input;
        }
        const save=element("button","保存说明");
        save.type="submit";
        form.append(save);
        form.onsubmit=event=>{
          event.preventDefault();
          if(busy||pendingAlbum) {statusText.textContent="请先完成或退出本次照片上传";return;}
          change({album:album.id,revision:album.revision,action:"edit_caption",asset:photo.id,alt:fields.alt.value,caption:fields.caption.value});
        };
        editor.append(form);row.append(editor);
        button(row,"移除照片","remove",{asset:photo.id});
      }
      if (steward && album.state==="submitted") button(row,photo.approved?"取消照片批准":"批准照片","review",{asset:photo.id,approved:!photo.approved});
      box.append(row);
    }
    if (album.mine && album.state==="draft") {
      const form = document.querySelector("#upload").content.firstElementChild.cloneNode(true);
      const descriptions = form.querySelector(".descriptions");
      let batch = null;
      form.elements.photo.onchange = () => {
        descriptions.replaceChildren();
        for (const file of form.elements.photo.files) {
          const label = element("label",file.name + " · 照片说明（选填）");
          const input = element("input","");
          input.maxLength = 150;
          input.placeholder = "留空自动填写";
          label.append(input);
          descriptions.append(label);
        }
      };
      const resetBatch = element("button","退出本次上传并刷新相册");
      resetBatch.type = "button";
      resetBatch.hidden = true;
      resetBatch.onclick = async () => {
        if (busy || !confirm("已成功入库的照片会保留；未入库的照片和本次未保存说明将清除。确认退出？")) return;
        busy = true;
        try { await load(); pendingAlbum=null; }
        catch(error) { statusText.textContent=error.message; }
        finally { busy=false; }
      };
      form.append(resetBatch);
      form.onsubmit = async event => {
        event.preventDefault();
        if (busy || (pendingAlbum && pendingAlbum!==album.id)) return;
        busy = true;
        if(!batch) batch={files:Array.from(form.elements.photo.files),inputs:Array.from(descriptions.querySelectorAll("input"),input=>input.value.trim()),cursor:0,payload:null,saved:0,recovered:0};
        const {files,inputs}=batch;
        const failures = [];
        batchPending = true;
        pendingAlbum=album.id;
        const controls = Array.from(form.elements);
        controls.forEach(control => { control.disabled = true; });
        try {
          while(batch.cursor<files.length) {
            const index=batch.cursor,file=files[index];
            statusText.textContent = "正在处理 " + (index+1) + "/" + files.length + " · " + file.name;
            try {
              const image = batch.payload ||= await TentMediaUpload.payload(file);
              const body = {action:"upload",album:album.id,revision:album.revision,alt:inputs[index],consent:true,...image};
              const result = await TentMediaRetry.upload(request,(id,hash)=>request(null,"?album="+encodeURIComponent(id)+"&receipt="+encodeURIComponent(hash)),body);
              album.revision = result.revision;
              if(result.recovered) batch.recovered++; else batch.saved++;
              batch.cursor++;
              batch.payload=null;
            } catch (error) {
              failures.push(file.name + "：" + error.message);
              if(index+1 < files.length) failures.push("尚未处理："+files.slice(index+1).map(f=>f.name).join("、"));
              break;
            }
          }
          if(!failures.length) {
            try { await load(); batchPending=false; pendingAlbum=null; }
            catch { failures.push("相册列表暂未刷新，可重新核验本批"); }
          }
          resetBatch.hidden = !failures.length;
          statusText.textContent = ["本批新增 "+batch.saved+" 张","本批已核实入库 "+batch.recovered+" 张",...failures,...(failures.length?["本页保留所选文件和说明，可重新点击上传继续"]:[])].join(" · ");
        } finally {
          controls.forEach(control => { control.disabled = batchPending && control!==resetBatch && control.type!=="submit"; });
          const submitButton=form.querySelector('button:not([type])');
          if(submitButton) submitButton.disabled=false;
          busy = false;
        }
      };
      box.append(form);
      if (album.photos.length) button(box,"提交审核","submit");
    }
    if (steward && album.state==="submitted") {
      if (album.photos.some(photo => !photo.approved)) {
        button(box,"一键批准整册（"+album.photos.length+" 张）","approve_all");
      }
      button(box,"退回修改","return");
      if (album.photos.length && album.photos.every(p=>p.approved)) button(box,"批准相册","approve");
    }
    if (album.state==="published") {
      const link = element("a","查看营火之地相册");
      link.href = publicAlbumUrl(album.id);
      const verifyButton = element("button","重新核验公开照片");
      verifyButton.onclick = async () => {
        if (busy || pendingAlbum) return;
        busy = true;
        verifyButton.disabled = true;
        try { await checkPublished(album); }
        catch (error) { statusText.textContent = "公开核验未通过：" + error.message; }
        finally { busy = false; verifyButton.disabled = false; }
      };
      box.append(link,verifyButton);
      if (album.mine || steward) {
        const title=album.title+"【增补】";
        const add=element("button","增补照片");
        add.onclick=()=>{
          if (busy || pendingAlbum || batchPending) return;
          if (!confirm("为「"+album.title+"」建立增补草稿？")) return;
          change({action:"create",title,location:album.location,date:album.date});
        };
        box.append(add);
      }
    }
    if (steward && album.state==="approved") {
      if (supplement) button(box,"退回增补草稿","return_supplement");
      if (!supplement) button(box,"发布到营火之地","publish");
      else if (targets.length!==1) box.append(element("p","找不到唯一匹配的已发布原册，请核对名称、地点与日期。"));
      else {
        const target=targets[0];
        const merge=element("button","合并到原相册并发布");
        merge.onclick=()=>{
          if (busy || pendingAlbum || batchPending) return;
          if (!confirm("将已审核的 "+album.photos.length+" 张照片追加到「"+target.title+"」并立即公开？")) return;
          change({action:"append_approved",album:album.id,revision:album.revision,target:target.id,
            targetRevision:target.revision},undefined,{...target,photos:[...target.photos,...album.photos]});
        };
        box.append(merge);
      }
    }
    if (steward && ["approved","submitted","published"].includes(album.state)) button(box,"撤回相册","withdraw");
  }
}
document.querySelector("#create").onsubmit = event => {
  event.preventDefault();
  change({action:"create",...Object.fromEntries(new FormData(event.target))},event.target);
};
load().catch(error => { statusText.textContent = error.message; });
window.addEventListener("pageshow", event => {
  if (event.persisted && !busy && !pendingAlbum) load().catch(error => { statusText.textContent = error.message; });
});
