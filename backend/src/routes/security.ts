import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { checkRole } from '../middleware/rbac';
import { sendEmail } from '../utils/email';

const security = Router();
const limit = rateLimit({windowMs: 15*60*1000, max: 10});
const digest = (value:string) => createHash('sha256').update(value).digest('hex');

security.post('/auth/forgot-password',limit,async(req,res,next)=>{
  try {
    const input=z.string().trim().email().max(320).safeParse(req.body?.email);
    if (!input.success) return void res.status(400).json({success:false});
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM)
      return void res.status(503).json({success:false,message:'Password recovery mail is unavailable.'});
    const token=randomBytes(32).toString('hex');
    const passwordResetToken=digest(token);
    const result=await prisma.user.updateMany({
      where:{email:input.data,isActive:true,deletedAt:null},
      data:{passwordResetToken,passwordResetExpiry:new Date(Date.now()+15*60000)}
    });
    res.status(202).json({success:true,message:'If eligible, check your email for a reset code.'});
    if(result.count) {
      try {
        await sendEmail({to:input.data,subject:'URDIGIX password reset',html:'Enter this code on the CRM sign-in page within 15 minutes. <code>'+token+'</code>'});
      } catch {
        console.error('Password recovery mail delivery failed');
        await prisma.user.updateMany({where:{passwordResetToken},data:{passwordResetToken:null,passwordResetExpiry:null}});
      }
    }
  } catch(error){ if(!res.headersSent) next(error); else console.error('Password recovery cleanup failed'); }
});

security.post('/auth/reset-password',limit,async(req,res,next)=>{
  try {
    const input=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password:z.string().min(12).max(72).refine(p=>Buffer.byteLength(p)<=72)}).safeParse(req.body);
    if(!input.success) return void res.status(400).json({success:false});
    const passwordHash=await bcrypt.hash(input.data.password,12);
    const result=await prisma.user.updateMany({
      where:{passwordResetToken:digest(input.data.token),passwordResetExpiry:{gt:new Date()},isActive:true,deletedAt:null},
      data:{passwordHash,passwordResetToken:null,passwordResetExpiry:null,refreshToken:null}
    });
    res.status(result.count?200:400).json({success:result.count===1});
  }catch(error){next(error);}
});

const admin=checkRole(['SUPER_ADMIN']);
security.get('/settings/access',authenticate,admin,async(_req,res,next)=>{
  try {
    const [roles,permissions,users,employees]=await Promise.all([
      prisma.role.findMany({select:{id:true,name:true,permissions:{select:{permissionId:true}}}}),
      prisma.permission.findMany({select:{id:true,module:true,action:true},orderBy:[{module:'asc'},{action:'asc'}]}),
      prisma.user.findMany({where:{deletedAt:null,isActive:true},select:{id:true,email:true,roles:{select:{roleId:true}},employee:{select:{id:true}}}}),
      prisma.employee.findMany({where:{deletedAt:null,status:"ACTIVE",userId:null},select:{id:true,employeeId:true,email:true}})
    ]);
    res.json({success:true,data:{roles,permissions,users,employees}});
  }catch(error){next(error);}
});

security.post('/settings/employee-link',authenticate,admin,async(req,res,next)=>{
  try {
    const input=z.object({employeeId:z.string().uuid(),userId:z.string().uuid()}).strict().safeParse(req.body);
    if(!input.success)return void res.status(400).json({success:false});
    const {employeeId,userId}=input.data;
    const linked=await prisma.$transaction(async tx=>{
      const account=await tx.user.findFirst({where:{id:userId,isActive:true,deletedAt:null,employee:null},select:{email:true}});
      if(!account)return false;
      const updated=await tx.employee.updateMany({where:{id:employeeId,userId:null,status:'ACTIVE',deletedAt:null,
        email:{equals:account.email,mode:'insensitive'}},data:{userId}});
      if(!updated.count)return false;
      await tx.activityLog.create({data:{userId:req.user!.userId,entityType:'Employee',entityId:employeeId,
        action:'UPDATE',description:'Linked existing user account',newValues:{userId}}});
      return true;
    },{isolationLevel:'Serializable'});
    if(!linked)return void res.status(409).json({success:false,message:'Account unavailable or employee email mismatch.'});
    res.json({success:true,data:{employeeId,userId}});
  }catch(error){next(error);}
});

security.put('/settings/access',authenticate,admin,async(req,res,next)=>{
  try {
    const input=z.object({roleId:z.string().uuid(),enabled:z.boolean(),permissionId:z.string().uuid().optional(),
      userId:z.string().uuid().optional()}).strict().safeParse(req.body);
    if(!input.success || Boolean(input.data.userId)===Boolean(input.data.permissionId) || input.data.userId===req.user!.userId)
      return void res.status(400).json({success:false});
    const {roleId,permissionId,userId,enabled}=input.data;
    await prisma.$transaction(async tx=>{
      await tx.role.findFirstOrThrow({where:{id:roleId,name:{not:'SUPER_ADMIN'}}});
      if(userId){
        await tx.user.findFirstOrThrow({where:{id:userId,isActive:true,deletedAt:null,roles:{none:{role:{name:'SUPER_ADMIN'}}}}});
        if(enabled) await tx.userRole.createMany({data:[{userId,roleId}],skipDuplicates:true});
        else await tx.userRole.deleteMany({where:{userId,roleId}});
      } else {
        if(enabled) await tx.rolePermission.createMany({data:[{roleId,permissionId}],skipDuplicates:true});
        else await tx.rolePermission.deleteMany({where:{roleId,permissionId}});
      }
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Role',entityId:roleId,
        description:enabled?'Granted access':'Revoked access',newValues:{userId,permissionId,enabled}}});
    });
    res.json({success:true,data:{enabled}});
  }catch(error){next(error);}
});
export default security;
