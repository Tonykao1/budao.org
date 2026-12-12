const chrome=require('/tmp/gqa/node_modules/@sparticuz/chromium')
const {chromium}=require('/tmp/gqa/node_modules/playwright-core')
const fs=require('fs')
;(async()=>{
 const browser=await chromium.launch({args:[...chrome.args,'--disable-gpu','--disable-dev-shm-usage'],executablePath:await chrome.executablePath(),headless:true})
 try{
 const page=await browser.newPage({hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log('GQA ERROR',e.message,e.stack.slice(0,350))})
 await page.route('**/*',async route=>{
   let u=new URL(route.request().url()),action=u.searchParams.get('grotto')
   if(action?.endsWith('.html'))return route.fulfill({contentType:'text/html',body:require('../api/_security/grotto-scenes/'+action.replace('.html','.json')).join('\n')})
   if(action)return route.fulfill({json:{start:action==='light'?Date.now():null,clock:Date.now(),tree:null}})
   await route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="utf-8"><style>'+fs.readFileSync('pasture-grotto.css')+'</style><main class="grotto-wonder"><div class="grotto-wonder-stage"></div><button data-grotto-wonder-return>返回</button></main><script>'+fs.readFileSync('grotto-r2/rooms.js')+';BudaoGrottoRooms.mount(document.querySelector(".grotto-wonder-stage"))</script>'})
 })
 page.setDefaultTimeout(12000)
 await page.goto('https://localhost/')
 for(const [width,height] of [[1280,800],[390,844],[844,390]]){
  await page.setViewportSize({width,height})
  for(let i=0;i<7;i++){
   await page.evaluate(i=>{const select=document.querySelector('select');select.selectedIndex=i;select.dispatchEvent(new Event('change'))},i)
   const f=page.frameLocator('iframe')
   const canvas=f.locator('canvas').first()
   await canvas.waitFor()
   await page.waitForTimeout(240)
   if(i===2||i===5)await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.__audit?.ready)
   if(width===1280&&i>0&&i<6){
     const proof=await canvas.evaluate(c=>{
       const t=document.createElement('canvas');t.width=330;t.height=Math.round(330*c.height/c.width);
       t.getContext('2d').drawImage(c,0,0,t.width,t.height);
       return t.toDataURL('image/jpeg',.76).split(',')[1];
     })
     for(let j=0;j<proof.length;j+=2300)console.log('PAINT'+i+'#'+j+'#'+proof.slice(j,j+2300))
   }
   if(i===2)await f.getByText('下一幅 ›',{exact:true}).click()
   if(i===5)await f.getByText('山河 ›',{exact:true}).click()
   const box=await canvas.boundingBox()
   console.log("GQA",width,i,JSON.stringify(box),await canvas.evaluate(c=>c.ownerDocument.body.scrollHeight-c.ownerDocument.defaultView.innerHeight))
   if(i!==6)await canvas.tap({force:true})
   if(i===1){
     await f.getByText('记下旋律',{exact:true}).click()
     await canvas.press('a')
     await f.getByText('结束记录',{exact:true}).click()
     await f.getByText('回听',{exact:true}).click()
   }
   if(i===3)await f.getByText('辨花',{exact:true}).click()
   if(i===4)await f.locator('.controls button').last().click()
   if(i===5){
    await f.locator('summary').click()
    await f.getByText('提笔',{exact:true}).click()
    await f.getByText('留住此窗',{exact:true}).click()
   }
   if(i===6)await f.locator('#lf-enter').click()
   await page.locator(".grotto-room-toolbar button:nth-child(4)").click()
   await page.waitForTimeout(90)
   await page.locator('.grotto-reveal').click()
  }
 }
 if(errors.length)throw Error(errors.join(',').slice(0,200))
 console.log('GQA PASSED')
 }finally{await browser.close()}
})()
