"use strict";
(function(root,factory) {
  const api=factory();
  if(typeof module==="object" && module.exports) module.exports=api;
  else root.TentMediaRetry=api;
})(typeof globalThis!=="undefined"?globalThis:this,()=>{
  const recoverable = error => !error.status || error.status>=500 ||
    ["duplicate_photo","revision_conflict"].includes(error.reason);
  async function upload(request,receipt,body) {
    const old=body.revision;
    for(let attempt=0;attempt<2;attempt++) {
      try {
        const result=await request(body);
        if(result.id!==body.album || result.state!=="draft" || result.revision!==old+1)
          throw Error("上传回执异常");
        return {...result,recovered:false};
      } catch(error) {
        if(!recoverable(error)) throw error;
        const current=await receipt(body.album,body.sha256);
        if(current.id!==body.album || current.state!=="draft" ||
          !Number.isInteger(current.revision) || current.revision<old || current.revision>old+1)
          throw Error("相册已发生其他变更，请核对后再继续");
        if(current.asset) {
          const alt=(body.alt||"").trim(), caption=(body.caption||"").trim();
          if((alt && current.alt!==alt) || (caption && current.caption!==caption))
            throw Error("已有相同照片，但说明不一致，请人工核对");
          return {id:body.album,state:"draft",revision:current.revision,recovered:true};
        }
        if(current.revision!==old) throw Error("相册版本已变化，请核对后再继续");
        if(error.reason==="duplicate_photo" || error.reason==="revision_conflict" || attempt===1)
          throw error;
        // Retry exactly the same payload and revision only after a negative receipt.
      }
    }
  }
  return {upload};
});
