// Run from the backend directory with an authorized, preferably read-only DATABASE_URL.
const {PrismaClient}=require('@prisma/client');
const db=new PrismaClient({log:[]});
const sql=require('node:fs').readFileSync(require('node:path').join(__dirname,'reconcile.sql'),'utf8');
async function reconcile(){
  const [row]=await db.$transaction(async tx=>{
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '10s'");
    return tx.$queryRawUnsafe(sql);
  },{timeout:12000});
  console.log(JSON.stringify(row));
  if(row.invalid_links || row.amount_mismatches || row.invalid_balances)process.exitCode=1;
}
reconcile().catch(()=>{console.error('Reconciliation unavailable. Check database access and schema.');process.exitCode=2;}).finally(()=>db.$disconnect());
