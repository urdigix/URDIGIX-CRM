// Run from backend after building both apps and migrating disposable PostgreSQL.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
assert.equal(process.env.DATABASE_URL,'postgresql://audit@127.0.0.1:54818/postgres');
Object.assign(process.env,{WEB_ROOT:path.resolve('../frontend/dist'),JWT_ACCESS_SECRET:randomUUID(),
 JWT_REFRESH_SECRET:randomUUID(),UPLOAD_DIR:require('fs').mkdtempSync('/tmp/urd-browser-')});
const db=require('../dist/config/database').default;
const app=require('../dist/app').default;
const tls=process.env.TEST_TLS_DIR;
const server=(tls?require('node:https').createServer({
 key:require('fs').readFileSync(path.join(tls,'key.pem')),
 cert:require('fs').readFileSync(path.join(tls,'cert.pem'))
},app):app).listen(0,'127.0.0.1');
let browser;
async function run(){
 const key='QA-URD-'+randomUUID().slice(0,8),email=key+'@example.test',password=randomUUID();
 await db.user.create({data:{email,firstName:'QA',lastName:'Audit',passwordHash:await require('bcryptjs').hash(password,10),
 roles:{create:{role:{connectOrCreate:{where:{name:'SUPER_ADMIN'},create:{name:'SUPER_ADMIN',displayName:'Audit'}}}}}}});
 const client=await db.client.create({data:{email,companyName:key,contactPerson:'Tester'}});
 const engine=process.env.ENGINE||'chromium';
 const bundled=process.env.BUNDLED ? (await import(require.resolve('@sparticuz/chromium'))).default:null;
 browser=await require('playwright')[engine].launch(bundled?{args:bundled.args,executablePath:await bundled.executablePath()}:process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{});
 const p=await browser.newPage({ignoreHTTPSErrors:!!tls,timezoneId:'America/New_York'});
 p.setDefaultTimeout(15000);console.log('Engine',engine,browser.version());
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const base=(tls?'https':'http')+'://127.0.0.1:'+server.address().port;
 p.on('requestfailed',r=>console.log('Request failure',r.resourceType(),r.failure()?.errorText));
 await p.goto(base+'/login');
 await p.locator('input[type=email]').fill(email);
 await p.locator('input[type=password]').fill(password);
 await p.locator('button[type=submit]').click();
 await p.getByLabel('From',{exact:true}).waitFor();
 const period=p.waitForResponse(r=>r.url().includes('/dashboard/stats?from=2001-01-01&to=2001-01-31'));
 await p.getByLabel('From',{exact:true}).fill('2001-01-01');
 await p.getByLabel('To',{exact:true}).fill('2001-01-31');
 await p.getByText('Apply',{exact:true}).click();
 assert.equal((await (await period).json()).data.totalRevenue,0);
 await p.getByText('No records for this period').first().waitFor();
 console.log('PASS empty period and selector');
 const search=p.getByLabel('Search CRM');
 await search.fill(key);
 await p.getByRole('option').filter({hasText:key}).waitFor();
 await search.press('Enter');
 assert.equal(await p.getByRole("dialog").locator("h2").textContent(),key);
 await p.keyboard.press('Escape');
 assert.equal(await p.getByRole('dialog').count(),0);
 console.log('PASS login search Enter and Escape');
 for(const [n,route] of [[0,'projects'],[1,'activities']]){
   await p.getByText('View All',{exact:true}).nth(n).click();
   await p.waitForURL(base+'/'+route);
   await p.goto(base);
 }
 const sizes=[[320,568],[360,800],[375,812],[390,844],[412,915],[768,1024],[1024,768],[1366,768],[1920,1080]];
 for(const route of ['','calendar','clients','projects','tasks','invoices','payments','employees','documents','activities','reports','settings']){
   await p.goto(base+'/'+route);
   await p.locator('main h1').first().waitFor();
   await p.waitForLoadState('networkidle');
   const bad=[];
   for(const [width,height] of sizes){
     await p.setViewportSize({width,height});
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const overflow=await p.evaluate(()=>[document.documentElement,document.querySelector('main'),document.querySelector('header')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.tagName,el.scrollWidth,el.clientWidth,[...el.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>innerWidth).slice(0,3).map(x=>x.tagName+':'+String(x.className).slice(0,38))]));
     if(overflow.length){if(!bad.length)console.log(JSON.stringify(overflow));bad.push(width);}
   }
   if(bad.length)process.exitCode=1;
   console.log('WIDTH',route||'dashboard',bad.join(',')||'PASS');
 }
 if(process.env.EXPORT_DIR){
   await p.goto(base+'/reports');
   await p.getByText('Completed payments (INR)',{exact:true}).waitFor();
   for(const name of ['CSV','Excel','PDF']){
     const [download]=await Promise.all([p.waitForEvent('download'),p.getByText(name,{exact:true}).click()]);
     await download.saveAs(path.join(process.env.EXPORT_DIR,download.suggestedFilename()));
   }
   console.log('DB revenue',String((await db.payment.aggregate({where:{status:'COMPLETED',currency:'INR'},_sum:{amount:true}}))._sum.amount));
 }
 await p.goto(base+'/settings');
 await p.getByText('Security & Auth',{exact:true}).click();
 await p.getByText('Link employee accounts',{exact:true}).click();
 await p.goto(base+'/documents');
 await p.getByText('New Folder',{exact:true}).click();
 await p.getByLabel('Folder Name').fill(key);
 await p.getByText('Create Folder',{exact:true}).click();
 const action=(name,button)=>p.getByText(name,{exact:true}).locator('../../..').getByRole('button',{name:button,exact:true});
 await action(key,'Open').click();
 await p.getByText('Back',{exact:true}).waitFor();
 await p.locator('input[type=file]').setInputFiles({name:key+'.txt',mimeType:'text/plain',buffer:Buffer.from('Preview '+key)});
 await action(key+'.txt','Preview').click();
 await p.getByRole('dialog').getByText('Preview '+key).waitFor();
 await p.keyboard.press('Escape');
 await action(key+'.txt','Rename or move').click();
 await p.getByLabel('Item name').fill(key+'-moved.txt');
 await p.getByLabel('Destination').selectOption('');
 await p.getByText('Save changes',{exact:true}).click();
 await p.getByRole('dialog').waitFor({state:'hidden'});
 await p.reload();
 await action(key+'-moved.txt','Download').waitFor();
 const moved=await db.document.findFirstOrThrow({where:{name:key+'-moved.txt'}});
 assert.equal(moved.parentId,null);
 console.log('PASS settings account panel, folder, upload, text preview, rename, move, reload and database readback');
 await p.goto(base+'/calendar');
 await p.locator('[aria-current=date]').waitFor();
 await p.getByLabel('Next month').click();
 assert.equal(await p.locator('[aria-current=date]').count(),0);
 await p.getByLabel('Previous month').click();
 await p.getByText('Schedule Event',{exact:true}).first().click();
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
 for(const [label,value] of [['Event Title',key],['Description','Test'],['Location','Test'],['Start Time',day+'T00:15'],['End Time',day+'T01:00']])
   await p.getByLabel(label,{exact:true}).fill(value);
 await p.getByText('Save Event').click();
 const event=p.locator('[aria-current=date]').getByTitle(key);
 await event.waitFor();
 await p.reload();await event.click();
 assert.equal(await p.getByLabel('Start Time').inputValue(),day+'T00:15');
 await p.getByLabel('Event Title').fill(key+' changed');
 await p.getByText('Save Event').click();
 await p.getByTitle(key+' changed').waitFor();
 p.once('dialog',d=>d.accept());
 await p.locator('button').filter({hasText:'Archive'}).last().click();
 await p.getByTitle(key+' changed').waitFor({state:'hidden'});
 if(process.env.EXPORT_DIR){
   const payment=await db.payment.create({data:{clientId:client.id,transactionId:key,amount:25,method:'CASH',status:'COMPLETED',paymentDate:new Date()}});
   await p.goto(base+'/payments');
   const row=p.getByRole('row').filter({hasText:key});
   await row.getByRole('button',{name:'Reverse payment'}).click();
   const button=p.getByRole('button',{name:'Confirm full reversal'});
   assert.ok(await button.isDisabled());
   await p.getByLabel('Reason (exclude private details)').fill('Duplicate entry');
   await button.click();
   await row.getByText('reversed',{exact:false}).waitFor();
   assert.equal((await db.paymentReversal.findUniqueOrThrow({where:{paymentId:payment.id}})).reason,'Duplicate entry');
   console.log('PASS full reversal confirmation and reason readback');
 }
 assert.equal(errors.length,0,errors.join(' '));
 console.log('PASS calendar create, IST date, reload, edit, archive, month navigation and both dashboard links');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server.close();await db.$disconnect()});
