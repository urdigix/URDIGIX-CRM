// Read-only checks for the cold copy of a fresh staging.cjs fixture.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
assert.equal(process.env.DATABASE_URL,'postgresql://audit@127.0.0.1:54818/postgres');
const db=require('../dist/config/database').default;
async function verify(){
 const task=await db.task.findFirstOrThrow({where:{title:'Assigned',deletedAt:null}});
 const employee=await db.employee.findFirstOrThrow({where:{userId:task.assigneeId}});
 const project=await db.project.findUniqueOrThrow({where:{id:task.projectId}});
 const client=await db.client.findUniqueOrThrow({where:{id:project.clientId}});
 const invoice=await db.invoice.findFirstOrThrow({where:{projectId:project.id,clientId:client.id},include:{payments:true}});
 assert.equal(invoice.status,'PAID');
 assert.equal(invoice.paidAmount.toString(),'123.45');
 assert.deepEqual(invoice.payments.map(p=>p.amount.toString()).sort(),['40.1','83.35']);
 assert.ok(invoice.payments.every(p=>p.clientId===client.id));
 assert.equal(employee.userId,task.assigneeId);
 const meeting=await db.calendarEvent.findFirstOrThrow({where:{title:'Linked',creatorId:task.creatorId}});
 const doc=await db.document.findFirstOrThrow({where:{type:'FILE',projectId:project.id,uploadedById:meeting.creatorId}});
 assert.equal(fs.readFileSync(path.join(process.env.RESTORED_UPLOADS,path.basename(doc.url)),'utf8'),'Linked');
 const ids=[client,project,task,invoice,employee,meeting,doc,...invoice.payments].map(x=>x.id);
 const logs=await db.activityLog.findMany({where:{userId:meeting.creatorId,entityId:{in:ids},action:'CREATE'}});
 assert.equal(new Set(logs.map(l=>l.entityId)).size,ids.length);
 console.log('PASS restored nine linked records, payment amounts, audit rows and file');
}
verify().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
