// Run only on a disposable local database after build and migration.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
assert.equal(process.env.DATABASE_URL, 'postgresql://audit@127.0.0.1:54818/postgres');
process.env.UPLOAD_DIR = require('fs').mkdtempSync('/tmp/crm-audit-');
process.env.JWT_ACCESS_SECRET = randomUUID();
process.env.JWT_REFRESH_SECRET = randomUUID();
const db = require('../dist/config/database').default;
process.env.SMTP_HOST='localhost';
process.env.SMTP_FROM='test@example.test';
let code;
require('../dist/utils/email').sendEmail=async mail=>{code=mail.html.match(/[a-f0-9]{64}/)[0]};
const server = require('../dist/app').default.listen(0,'127.0.0.1');
const email = randomUUID()+'@example.test', password = randomUUID();
let token;
async function call(method,path,data,status=200) {
  const form = data instanceof FormData;
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
    method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(!form?{'Content-Type':'application/json'}:{})},
    body:form?data:JSON.stringify(data)
  });
  assert.equal(res.status,status,method+' '+path+' returned '+res.status);
  if(!res.headers.get('content-type')?.includes('json'))return Buffer.from(await res.arrayBuffer());
  return (await res.json()).data;
}
async function run(){
  const role = await db.role.upsert({where:{name:'SUPER_ADMIN'},update:{},create:{name:'SUPER_ADMIN',displayName:'Audit'}});
  const user = await db.user.create({data:{firstName:'Test',lastName:'Audit',email,passwordHash:await require('bcryptjs').hash(password,10),roles:{create:{roleId:role.id}}}});
  const login=async()=>{token=(await call('POST','auth/login',{email,password})).token};
  delete process.env.SMTP_HOST;
  await call('POST','auth/forgot-password',{email},503);
  process.env.SMTP_HOST='localhost';
  const original=await call('POST','auth/login',{email,password});
  token=original.token;
  const rotated=await call('POST','auth/refresh',{refreshToken:original.refreshToken});
  await call('GET','auth/me',undefined,401);
  await call('POST','auth/refresh',{refreshToken:original.refreshToken},401);
  token=rotated.token;
  assert.equal((await call('GET','auth/me')).id,user.id);
  console.log('PASS session rotation and previous refresh/access rejection');
  assert.ok((await db.user.findUnique({where:{id:user.id}})).lastLoginAt);
  const profile={name:randomUUID(),email,phone:'',website:'',address:'',city:'',state:'',pincode:''};
  await call('PUT','settings/company',profile);
  assert.deepEqual(JSON.parse((await db.setting.findFirst({where:{key:'profile'}})).value),profile);
  const previous=token;
  await call('POST','auth/logout');
  await call('GET','auth/me',undefined,401);
  await login();
  const current=token;token=previous;
  await call('GET','auth/me',undefined,401);
  token=current;
  assert.deepEqual(await call('GET','settings/company'),profile);
  const access=await call('GET','settings/access');
  assert.ok(!JSON.stringify(access).includes('passwordHash'));
  const viewer=await db.role.upsert({where:{name:'VIEWER'},update:{},create:{name:'VIEWER',displayName:'Viewer'}});
  const perm=await db.permission.upsert({where:{module_action:{module:'clients',action:'read'}},update:{},create:{module:'clients',action:'read'}});
  for(const enabled of [true,false]){
    await call('PUT','settings/access',{roleId:viewer.id,permissionId:perm.id,enabled});
    assert.equal(await db.rolePermission.count({where:{roleId:viewer.id,permissionId:perm.id}}),Number(enabled));
  }
  console.log('PASS role grants and revocation');
  console.log('PASS login/logout and profile readback');
  const adminToken=token;
  for(const name of ['ADMIN','MANAGER','EMPLOYEE','VIEWER']){
    const assigned=await db.role.upsert({where:{name},update:{},create:{name,displayName:name}});
    const address=randomUUID()+'@example.test';
    await db.user.create({data:{firstName:'Example',lastName:name,email:address,passwordHash:user.passwordHash,roles:{create:{roleId:assigned.id}}}});
    token=(await call('POST','auth/login',{email:address,password})).token;
    await call('GET','clients',undefined,403);
    await db.rolePermission.create({data:{roleId:assigned.id,permissionId:perm.id}});
    await call('GET','clients');
    await call('POST','clients',{},403);
    await db.rolePermission.deleteMany({where:{roleId:assigned.id,permissionId:perm.id}});
    await call('GET','clients',undefined,403);
  }
  token=adminToken;
  console.log('PASS four non-super roles: client read grant, write denied and read revoked');
  const client=await call('POST','clients',{companyName:'Synthetic',contactPerson:'Test',email},201);
  assert.equal((await db.client.findUnique({where:{id:client.id}})).email,email);
  const extra=await call('POST','clients',{companyName:'Temporary',contactPerson:'Test',email:randomUUID()+'@example.test'},201);
  const project=await call('POST','projects',{name:'Temporary',clientId:extra.id,startDate:'2026-12-01'},201);
  const task=await call('POST','tasks',{title:'Temporary',projectId:project.id,dueDate:'2026-12-12'},201);
  await call('DELETE','clients/'+extra.id,undefined,409);
  await call('DELETE','projects/'+project.id,undefined,409);
  assert.equal((await db.client.findUnique({where:{id:extra.id}})).deletedAt,null);
  assert.equal((await db.project.findUnique({where:{id:project.id}})).deletedAt,null);
  console.log('PASS archive blocked while client and project have active children');
  for (const [model,row,field] of [['task',task,'title'],['project',project,'name'],['client',extra,'companyName']]) {
    const route=model+'s',path=route+'/'+row.id;
    const read=()=>db[model].findUnique({where:{id:row.id}});
    assert.equal((await read())[field],'Temporary');
    await call('PUT',path,{[field]:'Changed'});
    assert.equal((await read())[field],'Changed');
    assert.ok((await call('GET',route)).some(r=>r.id===row.id&&r[field]==='Changed'));
    await call('DELETE',path);
    assert.ok((await read()).deletedAt);
    assert.ok(!(await call('GET',route)).some(r=>r.id===row.id));
    assert.equal((await call('GET','activities')).filter(r=>r.entityId===row.id).length,3);
  }
  const note=await db.notification.create({data:{userId:user.id,title:'Test',message:'Synthetic'}});
  assert.ok((await call('GET','notifications')).some(n=>n.id===note.id));
  await call('PATCH','notifications/'+note.id+'/read');
  assert.ok((await db.notification.findUnique({where:{id:note.id}})).readAt);
  assert.equal((await call('GET','dashboard/stats')).totalClients,await db.client.count({where:{deletedAt:null}}));
  console.log('PASS client project task CRUD, activities, notification read and dashboard count');
  const today='2026-12-12', bill={invoiceNumber:randomUUID(),clientId:client.id,issueDate:today,dueDate:today,totalAmount:100,subtotal:100,items:[{description:'Test',quantity:1,unitPrice:100,totalPrice:100}]};
  await call('POST','calendar',{title:'Invalid',startTime:today,endTime:today},400);
  await call('POST','invoices',{...bill,dueDate:'2026-12-10'},400);
  const inv=await call('POST','invoices',bill,201);
  await call('POST','invoices',bill,409);
  await call('POST','invoices',{...bill,subtotal:100.001,totalAmount:100.001},400);
  const path='invoices/'+inv.id;
  await call('PUT',path,{dueDate:'2026-12-20'});
  assert.equal((await db.invoice.findUnique({where:{id:inv.id}})).dueDate.toISOString().slice(0,10),'2026-12-20');
  assert.equal((await call('GET',path+'/pdf')).subarray(0,4).toString(),'%PDF');
  const pay={invoiceId:inv.id,clientId:client.id,amount:40,method:'CASH',paymentDate:today,status:'COMPLETED',transactionId:randomUUID()};
  await call('POST','payments',{...pay,amount:-1},400);
  await call('POST','payments',pay,201);
  await call('POST','payments',pay,409);
  await call('POST','payments',{...pay,amount:61,transactionId:randomUUID()},409);
  await call('DELETE',path,undefined,409);
  const read=()=>db.invoice.findUnique({where:{id:inv.id},include:{payments:true}});
  assert.equal((await read()).paidAmount.toString(),'40');
  assert.equal((await read()).status,'PARTIALLY_PAID');
  const race=await Promise.allSettled([1,2].map(()=>call('POST','payments',{...pay,amount:60,transactionId:randomUUID()},201)));
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.match(String(race.find(r=>r.status==='rejected').reason),/409/);
  const result=await read();
  assert.equal(result.status,'PAID');assert.equal(result.paidAmount.toString(),'100');assert.equal(result.payments.length,2);
  const linked=await call('POST','projects',{name:'Linked',clientId:client.id,status:'IN_PROGRESS'},201);
  const employee=await call('POST','employees',{employeeId:randomUUID(),firstName:'Linked',lastName:'Tester',email:randomUUID()+'@example.test',joiningDate:today},201);
  // Employee provisioning has no UI for linking an existing account. Use an isolated fixture.
  await db.employee.update({where:{id:employee.id},data:{userId:user.id}});
  const assignedTask=await call('POST','tasks',{title:'Assigned',assigneeId:user.id,projectId:linked.id},201);
  assert.equal((await db.task.findUnique({where:{id:assignedTask.id}})).assigneeId,user.id);
  const decimal=await call('POST','invoices',{...bill,projectId:linked.id,invoiceNumber:randomUUID(),status:'SENT',
    subtotal:123.45,totalAmount:123.45,items:[{description:'Sample',quantity:1,unitPrice:123.45,totalPrice:123.45}]},201);
  const range='dashboard/stats?from='+today+'&to='+today;
  await call('GET','dashboard/stats?from=2026-12-13&to=2026-12-10',undefined,400);
  for(const [amount,pending,revenue] of [[40.10,83.35,140.10],[83.35,0,223.45]]){
    await call('POST','payments',{...pay,invoiceId:decimal.id,transactionId:randomUUID(),amount},201);
    const stats=await call('GET',range);
    assert.equal(stats.pendingPayments,pending);
    assert.equal(stats.totalRevenue,revenue);
  }
  assert.equal((await db.invoice.findUnique({where:{id:decimal.id}})).paidAmount.toString(),'123.45');
  const meeting=await call('POST','calendar',{title:'Linked',startTime:today+'T00:10:00+05:30',endTime:today+'T01:00:00+05:30'},201);
  assert.equal((await db.calendarEvent.findUnique({where:{id:meeting.id}})).startTime.toISOString(),'2026-12-11T18:40:00.000Z');
  const folder=await call('POST','documents/folder',{name:'Linked',projectId:linked.id},201);
  const upload=new FormData();upload.append('file',new Blob(['Linked'],{type:'text/plain'}),'linked.txt');
  upload.append('projectId',linked.id);upload.append('parentId',folder.id);
  const doc=await call('POST','documents/upload',upload,201);
  assert.equal((await call('GET','documents/'+doc.id+'/download')).toString(),'Linked');
  assert.equal(await db.activityLog.count({where:{entityId:assignedTask.id,userId:user.id,action:'CREATE'}}),1);
  console.log('PASS linked project, assignment, INR 123.45, dashboard 223.45, IST, folder, document and actor');
  const other=await call('POST','invoices',{...bill,invoiceNumber:randomUUID()},201);
  await call('DELETE','invoices/'+other.id);
  assert.equal((await db.invoice.findUnique({where:{id:other.id}})).status,'CANCELLED');
  console.log('PASS client, invoice, PDF, cancellation, duplicate and concurrent payments');
  for (const [route,model,field,body] of [
    ['employees','employee','firstName',{employeeId:randomUUID(),firstName:'Test',lastName:'Audit',email,joiningDate:today}],
    ['calendar','calendarEvent','title',{title:'Test',startTime:today,endTime:today+'T01:00:00Z'}]
  ]) {
    const row=await call('POST',route,body,201);
    const readRow=()=>db[model].findUnique({where:{id:row.id}});
    assert.equal((await readRow())[field],'Test');
    const {employeeId,...fields}=body;
    await call('PUT',route+'/'+row.id,{...fields,[field]:'Updated'});
    assert.equal((await readRow())[field],'Updated');
    assert.ok((await call('GET',route)).some(x=>x.id===row.id&&x[field]==='Updated'));
    await call('DELETE',route+'/'+row.id);
    assert.ok((await readRow()).deletedAt);
    assert.ok(!(await call('GET',route)).some(x=>x.id===row.id));
    assert.equal(await db.activityLog.count({where:{entityId:row.id}}),3);
    console.log('PASS',route,'CRUD, archive and activity rows');
  }
  const form=new FormData();form.append('file',new Blob([email],{type:'text/plain'}),'test.txt');
  const file=await call('POST','documents/upload',form,201);
  assert.equal(await db.documentVersion.count({where:{documentId:file.id,version:1}}),1);
  const url='documents/'+file.id;
  assert.equal((await call('GET',url+'/download')).toString(),email);
  const invalid=new FormData();invalid.append('file',new Blob(['invalid']),'invalid.pdf');
  await call('POST','documents/upload',invalid,400);
  const revision=new FormData();revision.append('file',new Blob(['revision']),'test.txt');
  await call('POST',url+'/versions',revision,201);
  assert.equal(await db.documentVersion.count({where:{documentId:file.id}}),2);
  assert.equal((await call('GET',url+'/download')).toString(),'revision');
  await call('DELETE',url);
  assert.ok((await db.document.findUnique({where:{id:file.id}})).deletedAt);
  await call('GET',url+'/download',undefined,404);
  await call('POST','auth/forgot-password',{email},202);
  assert.ok(code);
  const reset={token:code,password:randomUUID()};
  await call('POST','auth/reset-password',reset);
  await call('POST','auth/reset-password',reset,400);
  await call('GET','auth/me',undefined,401);
  token=(await call('POST','auth/login',{email,password:reset.password})).token;
  assert.equal((await db.user.findUnique({where:{id:user.id}})).passwordResetToken,null);
  console.log('PASS recovery, session invalidation and single use code');
  const outsider=await db.user.create({data:{firstName:'Other',lastName:'Test',email:randomUUID()+'@example.test',passwordHash:user.passwordHash}});
  const privateEvent=await db.calendarEvent.create({data:{creatorId:outsider.id,title:'Other',startTime:new Date(),endTime:new Date()}});
  const privateNote=await db.notification.create({data:{userId:outsider.id,title:'Other',message:'Other'}});
  assert.ok(!(await call('GET','calendar')).some(x=>x.id===privateEvent.id));
  await call('DELETE','calendar/'+privateEvent.id,undefined,404);
  await call('PATCH','notifications/'+privateNote.id+'/read',undefined,404);
  assert.equal((await db.notification.findUnique({where:{id:privateNote.id}})).isRead,false);
  assert.equal((await db.calendarEvent.findUnique({where:{id:privateEvent.id}})).deletedAt,null);
  console.log('PASS private calendar and notification isolation');
  await db.userRole.deleteMany({where:{userId:user.id}});
  for(const route of ['clients','projects','tasks','employees','invoices','payments','documents','settings/company','activities','dashboard/stats','settings/access'])
    await call('GET',route,undefined,403);
  console.log('PASS 11 permission checks after revocation');
  console.log('PASS document v1/v2, invalid PDF, byte comparison, archive and revoked role');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{server.close();await db.$disconnect()});
