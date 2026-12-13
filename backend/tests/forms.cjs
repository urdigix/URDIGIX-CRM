// DOM integration test. Requires jsdom, a production frontend build and disposable PostgreSQL.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
assert.equal(process.env.DATABASE_URL,'postgresql://audit@127.0.0.1:54818/postgres');
process.env.JWT_ACCESS_SECRET=randomUUID();
process.env.JWT_REFRESH_SECRET=randomUUID();
const db=require('../dist/config/database').default;
const server=require('../dist/app').default.listen(0,'127.0.0.1');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const password=randomUUID(),key='UI'+randomUUID().slice(0,8),email=key+'@example.test';
const html=fs.readFileSync('../frontend/dist/index.html','utf8');
const js=fs.readFileSync('../frontend/dist/'+html.match(/src="(.+?\.js)"/)[1],'utf8');
let w,auth;
const responses=[];
async function open(route){
  if(w){auth=w.localStorage.getItem('urdigix-auth');w.close();}
  const url='http://127.0.0.1:'+server.address().port+route;
  const dom=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true});w=dom.window;
  if(auth)w.localStorage.setItem('urdigix-auth',auth);
  w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
  w.ResizeObserver=class {observe(){}disconnect(){}unobserve(){}};
  w.TextDecoder=TextDecoder;w.TextEncoder=TextEncoder;
  w.confirm=()=>true;
  const original=w.XMLHttpRequest.prototype.open;
  w.XMLHttpRequest.prototype.open=function(method,url,...args){
    this.addEventListener('load',()=>responses.push([method,url,this.status]));
    return original.call(this,method,url,...args);
  };
  const mod=new (require('node:vm').SourceTextModule)(js,{context:dom.getInternalVMContext(),initializeImportMeta:meta=>{meta.url=url}});
  await mod.link(()=>{});await mod.evaluate();
  await delay(260);
}
async function submit(values){
  const inputs=[...w.document.querySelectorAll('form input:not([type=search]),form textarea')];
  assert.equal(inputs.length,values.length,'field count at '+w.location.pathname);
  inputs.forEach((el,i)=>{
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,values[i]);
    el.dispatchEvent(new w.Event('input',{bubbles:true}));
  });
  await delay(30);
  assert.ok(w.document.querySelector('form').checkValidity());
  w.document.querySelector('form').requestSubmit();
  await delay(550);
}
async function run(){
  const user=await db.user.create({data:{firstName:'Form',lastName:'Test',email,passwordHash:await require('bcryptjs').hash(password,10),
    roles:{create:{role:{connectOrCreate:{where:{name:'SUPER_ADMIN'},create:{name:'SUPER_ADMIN',displayName:'Audit'}}}}}}});
  await open('/login');await submit([email,password]);
  assert.ok((await db.user.findUnique({where:{id:user.id}})).lastLoginAt);
  const date='2026-12-12',end='2026-12-15';
  for(const [route,label,values,model,where] of [
    ['clients','Add Client',[key,'User',email,'1234567890','Testing','Test','City','State','123456'],'client',{email}],
    ['projects','Create Project',[key,'Test','100',date,end],'project',{name:key}],
    ['tasks','Add Task',[key,'Test',end],'task',{title:key}],
    ['invoices','Create Invoice',[key,date,end,'100','10','18'],'invoice',{invoiceNumber:key}],
    ['payments','Record Payment',['20',key,date],'payment',{transactionId:key}],
    ['employees','Add Employee',[key,'Test',email,'1234567890','Sales','Lead',date,'100'],'employee',{email}],
    ['calendar','Schedule Event',[key,'Testing',date+'T10:00',date+'T11:00','Room'],'calendarEvent',{title:key}]
  ]){
    await open('/'+route);
    const button=[...w.document.querySelectorAll('button')].find(el=>el.textContent.trim()===label);
    assert.ok(button,route);button.click();await delay(80);
    for(const field of ['Client','Project','Invoice']){
      const select=w.document.querySelector('form select[aria-label="'+field+'"]');
      if(!select)continue;
      const matchOption=()=>[...select.options].find(o=>o.text.startsWith(key+' ·'));
      for(let i=0;i<100 && !matchOption();i++)await delay(50);
      const option=matchOption();
      assert.ok(option,field+' picker');
      select.value=option.value;
      select.dispatchEvent(new w.Event('change',{bubbles:true}));
      await delay(70);
    }
    await submit(values);
    assert.ok(responses.some(([method,url,status])=>method==='POST'&&url==='/api/'+route&&status===201),route+' POST');
    const record=await db[model].findFirst({where});
    assert.ok(record,model);
    if(model==='invoice')assert.equal(record.totalAmount.toString(),'106.2');
    await open('/'+route);
    const match=async()=>{
      const search=w.document.querySelector('main input[placeholder^="Search"]');
      if(search){
        Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(search,key);
        search.dispatchEvent(new w.Event('input',{bubbles:true}));
        await delay(80);
      }
      assert.ok(w.document.querySelector('main').textContent.includes(key),route+' remount');
    };
    await match();
    const logout=[...w.document.querySelectorAll('button')].find(el=>el.textContent.trim()==='Logout');
    logout.click();await delay(160);
    assert.equal((await db.user.findUnique({where:{id:user.id}})).refreshToken,null);
    await open('/login');await submit([email,password]);
    await open('/'+route);await match();
    console.log('PASS form, API, DB and remount',route);
  }
  const prefix='Batch'+key;
  await db.client.createMany({data:Array.from({length:12},(_,i)=>({
    companyName:prefix+String(i).padStart(2,'0'),contactPerson:'Synthetic',email:prefix+i+'@example.test',
    status:i===11?'INACTIVE':'ACTIVE'
  }))});
  await open('/clients');
  const search=w.document.querySelector('main input[placeholder^="Search"]');
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(search,prefix);
  search.dispatchEvent(new w.Event('input',{bubbles:true}));
  await delay(70);
  const rows=()=>w.document.querySelectorAll('main tbody tr');
  assert.equal(rows().length,10);
  const heading=[...w.document.querySelectorAll('main th button')].find(el=>el.textContent.toLowerCase().includes('email'));
  assert.ok(heading);
  heading.click();await delay(60);
  heading.click();await delay(60);
  assert.ok(rows()[0].textContent.includes(prefix+'11'));
  heading.click();await delay(60);
  w.document.querySelector('[aria-label="Next page"]').click();await delay(70);
  assert.equal(rows().length,2);
  assert.ok(rows()[1].textContent.includes(prefix+'11'));
  const filter=w.document.querySelector('[aria-label="Filter by status"]');
  filter.value='inactive';filter.dispatchEvent(new w.Event('change',{bubbles:true}));await delay(70);
  assert.equal(rows().length,1);
  assert.ok(rows()[0].textContent.includes(prefix+'11'));
  assert.equal(await db.client.count({where:{companyName:{startsWith:prefix},status:'INACTIVE'}}),1);
  console.log('PASS 12 synthetic clients, search, pages 10/2, status filter and database match');
  await open('/settings');
  await submit([key,email,'1234567890','https://example.test','Test','City','State','123456']);
  assert.equal(JSON.parse((await db.setting.findFirst({where:{key:'profile'}})).value).name,key);
  await open('/settings');
  for(let i=0;i<100 && !w.document.querySelector('form input');i++)await delay(50);
  assert.equal(w.document.querySelector('form input').value,key);
  console.log('PASS settings form readback');
}
run().catch(e=>{console.error(e.message,e.stack?.split('\n')[1]?.slice(0,140),responses.slice(-5));process.exitCode=1})
.finally(async()=>{w?.close();server.close();await db.$disconnect()});
