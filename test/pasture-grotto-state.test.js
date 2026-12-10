const test=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {createHandler}=require('../api/_security/grotto-service');

test('grotto tree and daily candle survive concurrent requests and a device timezone change',async()=>{
  const db=new PGlite();
  try {
    await db.exec('CREATE TABLE pasture_users(id uuid PRIMARY KEY)');
    const user='00000000-0000-4000-8000-000000000001';
    await db.query('INSERT INTO pasture_users VALUES ($1)',[user]);
    const handler=createHandler(()=>async(parts,...args)=>{
      const statement=parts.reduce((text,part,i)=>text+(i?'$'+i:'')+part,'');
      return (await db.query(statement,args)).rows;
    });
    async function call(action,method='POST',zone='UTC'){
      const request={method,body:{},headers:{host:'budao.org',origin:'https://budao.org','content-type':'application/json'}};
      let result,code;
      const response={setHeader(){},status(value){code=value;return this},json(value){result=value}};
      await handler(request,response,new URL('https://budao.org/api/pasture-auth?grotto='+action+'&zone='+zone),user);
      assert.equal(code,200);
      return result;
    }
    assert.equal((await call('tree','GET')).tree,null);
    const [a,b]=await Promise.all([call('plant'),call('plant')]);
    assert.deepEqual(a,b);
    assert.deepEqual(a,await call('tree','GET'));
    const first=await call('light');
    assert.ok(Number.isFinite(first.start));
    assert.equal(first.start,(await call('light','POST','Asia/Shanghai')).start);
    await db.query("UPDATE pasture_grotto_state SET candle_at=now()-interval '2 days'");
    const [today]= (await db.query('SELECT candle_at FROM pasture_grotto_state')).rows;
    assert.ok((await call('light')).start>Date.parse(today.candle_at));
    assert.deepEqual(a,await call('tree','GET'));
  } finally {await db.close()}
});
