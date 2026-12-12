const chrome=require('/tmp/gqa/node_modules/@sparticuz/chromium')
const {chromium}=require('/tmp/gqa/node_modules/playwright-core')
const fs=require('fs')
;(async()=>{
 const browser=await chromium.launch({args:[...chrome.args,'--disable-gpu','--disable-dev-shm-usage'],executablePath:await chrome.executablePath(),headless:true})
 try{
 const page=await browser.newPage({hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log('GQA ERROR',e.stack.slice(0,350))})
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
   const box=await canvas.boundingBox()
   console.log("GQA",width,i,JSON.stringify(box),await canvas.evaluate(c=>c.ownerDocument.body.scrollHeight-c.ownerDocument.defaultView.innerHeight))
   if(i!==0&&i!==5&&i!==4)await canvas.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:0,buttons:1,clientX:box.width*.4,clientY:box.height*.4});await canvas.dispatchEvent('pointerup',{pointerType:'touch',pointerId:0,clientX:box.width*.4,clientY:box.height*.4})
   if(i===1){
     await f.getByText('记下旋律',{exact:true}).dispatchEvent('click')
     await canvas.dispatchEvent('keydown',{key:'a'})
     await f.getByText('结束记录',{exact:true}).dispatchEvent('click')
   }
   if(i===3)await f.getByText('辨花',{exact:true}).dispatchEvent('click')
   if(i===4)await f.locator('.controls button').last().dispatchEvent('click')
   if(i===5){
    await f.locator('summary').dispatchEvent('click')
    await f.getByText('提笔',{exact:true}).dispatchEvent('click')
    await f.getByText('留住此窗',{exact:true}).dispatchEvent('click')
   }
   if(i===6)await f.locator('#lf-enter').dispatchEvent('click')
   await page.locator(".grotto-room-toolbar button:nth-child(4)").dispatchEvent('click')
   await page.waitForTimeout(90)
   await page.locator('.grotto-reveal').dispatchEvent('click')
  }
 }
 if(errors.length)throw Error(errors.join(',').slice(0,200))
 console.log('GQA PASSED')
 }finally{await browser.close()}
})()
