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
  for(let i of [2]){
   await page.evaluate(i=>{const select=document.querySelector('select');select.selectedIndex=i;select.dispatchEvent(new Event('change'))},i)
   const f=page.frameLocator('iframe')
   const canvas=f.locator('canvas').first()
   await canvas.waitFor()
   await page.waitForTimeout(380)
   if(i===2||i===5)await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.__audit?.ready)
   const marks=await canvas.evaluate(c=>c.ownerDocument.defaultView.__audit.marks)
   const read=()=>canvas.evaluate(c=>{const a=c.ownerDocument.defaultView.__audit;return [a.active,a.marks[a.active][2]]})
   const aim=async n=>{
     const b=await canvas.boundingBox()
     await canvas.tap({position:{x:marks[n][0]*b.width,y:marks[n][1]*b.height}})
     await page.waitForTimeout(630)
     const [id,story]=await read()
     if(id!==n)throw Error('wrong spot '+id+' expected '+n)
     return story
   }
   const start=await aim(0)
   const other=await aim(11)
   const back=await aim(0)
   if(start===other||start===back||back!==await aim(0))throw Error('wall transition')
   console.log('WALL',width,start,other,back)
   await aim(5)
   if(width===1280){
     const proof=await canvas.evaluate(c=>{
       const t=document.createElement('canvas');t.width=520;t.height=Math.round(520*c.height/c.width);
       t.getContext('2d').drawImage(c,0,0,t.width,t.height);
       return t.toDataURL('image/jpeg',.76).split(',')[1];
     })
     for(let j=0;j<proof.length;j+=1600)console.log('PAINT'+i+'#'+j+'#'+proof.slice(j,j+1600))
   }
   if(i===2)await f.getByText('查看出处',{exact:true}).click()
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
   await page.waitForTimeout(180)
   if(i===2||i===3){
    const rect=await canvas.boundingBox()
    console.log('FIT',width,i,JSON.stringify(rect))
    if(Math.abs(rect.width-width)>1||Math.abs(rect.height-height)>1)throw Error('canvas does not fill screen')
   }
   await page.locator('.grotto-reveal').click()
  }
 }
 if(errors.length)throw Error(errors.join(',').slice(0,200))
 console.log('GQA PASSED')
 }finally{await browser.close()}
})()
