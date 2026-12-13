import { ClientStatus, ProjectStatus, ProjectPriority, TaskStatus, TaskPriority } from '@prisma/client';
import security from './security';
import { randomUUID, createHash } from 'node:crypto';
import { PaymentMethod, Prisma, EventType } from '@prisma/client';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { checkRole, checkPermission } from '../middleware/rbac';
import { validateRequest } from '../middleware/validate';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/token';
import { generateInvoicePDF } from '../utils/pdf';
import { logActivity } from '../middleware/auditLog';
import { upload, fileType } from '../middleware/upload';
import fs from 'fs';
import path from 'path';

const router = Router();
router.use(security);
const sessionHash = (token:string) => createHash('sha256').update(token).digest('hex');

const companyProfile = z.object({
  name: z.string().max(250), email: z.string().max(320),
  phone: z.string().max(64), website: z.string().max(2048),
  address: z.string().max(2000), city: z.string().max(200),
  state: z.string().max(200), pincode: z.string().max(32),
});
const profileId = '00000000-0000-4000-8000-000000000001';
router.get('/settings/company', authenticate, checkPermission('settings', 'read'), async (req, res, next) => {
  try {
    const row = await prisma.setting.findUnique({ where: { id: profileId } });
    res.json({ success: true, data: row ? companyProfile.parse(JSON.parse(row.value)) : {} });
  } catch (error) { next(error); }
});
router.put('/settings/company', authenticate, checkPermission('settings', 'update'), async (req, res, next) => {
  try {
    const result = companyProfile.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ success: false, message: 'Invalid company profile.' });
      return;
    }
    const value = JSON.stringify(result.data);
    await prisma.$transaction([prisma.setting.upsert({
      where: { id: profileId },
      create: { id: profileId, group: 'company', key: 'profile', type: 'json', value },
      update: { value },
    }),prisma.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Setting',entityId:profileId,description:'Saved company profile'}})]);
    res.json({ success: true, data: result.data });
  } catch (error) { next(error); }
});

// ==========================================
// 1. AUTHENTICATION MODULE
// ==========================================

const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
  }),
});

router.post('/auth/login', validateRequest(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: { roles: { include: { role: true } } },
    });

    if (!user || !user.isActive) {
      res.status(401).json({ success: false, message: 'Invalid credentials or inactive account.' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      res.status(401).json({ success: false, message: 'Invalid credentials.' });
      return;
    }

    const roles = user.roles.map((ur) => ur.role.name);
    const refreshToken = signRefreshToken({ userId: user.id, nonce: randomUUID() });
    const accessToken = signAccessToken({ userId: user.id, email: user.email, roles , session: sessionHash(refreshToken) });

    // Save refresh token
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: sessionHash(refreshToken), lastLoginAt: new Date() },
    });

    res.json({
      success: true,
      data: {
        token: accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          avatar: user.avatar,
          roles,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

const registerSchema = z.object({
  body: z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    password: z.string().min(6),
  }),
});

router.post('/auth/register', validateRequest(registerSchema), async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({ success: false, message: 'Public registration is disabled.' });
      return;
    }
    const { firstName, lastName, email, password } = req.body;

    const existingUser = await prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (existingUser) {
      res.status(400).json({ success: false, message: 'Email already registered.' });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const roleName = 'EMPLOYEE';
    const dbRole = await prisma.role.findFirst({
      where: { name: roleName },
    });

    if (!dbRole) {
      res.status(400).json({ success: false, message: `Invalid role requested: ${roleName}` });
      return;
    }

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
          isActive: true,
          isEmailVerified: false,
        },
      });

      await tx.userRole.create({
        data: {
          userId: newUser.id,
          roleId: dbRole.id,
        },
      });

      return newUser;
    });

    const roles = [dbRole.name];
    const refreshToken = signRefreshToken({ userId: user.id, nonce: randomUUID() });
    const accessToken = signAccessToken({ userId: user.id, email: user.email, roles , session: sessionHash(refreshToken) });

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: sessionHash(refreshToken) },
    });

    res.status(201).json({
      success: true,
      data: {
        token: accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          roles,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/auth/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (typeof refreshToken !== 'string' || !refreshToken) {
      res.status(400).json({ success: false, message: 'Refresh token is required.' });
      return;
    }

    const decoded = verifyRefreshToken(refreshToken);
    const user = await prisma.user.findFirst({
      where: { id: decoded.userId, refreshToken: sessionHash(refreshToken), isActive:true, deletedAt: null },
      include: { roles: { include: { role: true } } },
    });

    if (!user) {
      res.status(401).json({ success: false, message: 'Invalid or expired refresh token.' });
      return;
    }

    const roles = user.roles.map((ur) => ur.role.name);
    const newRefreshToken = signRefreshToken({ userId: user.id, nonce: randomUUID() });
    const newAccessToken = signAccessToken({ userId: user.id, email: user.email, roles , session: sessionHash(newRefreshToken) });

    await prisma.user.update({
      where: { id: user.id, refreshToken: sessionHash(refreshToken) },
      data: { refreshToken: sessionHash(newRefreshToken) },
    });

    res.json({
      success: true,
      data: {
        token: newAccessToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid refresh token.' });
  }
});

router.get('/auth/modules',authenticate,async(req,res,next)=>{
  try{
    const admin=req.user!.roles.includes('SUPER_ADMIN');
    const permissions=admin?[]:await prisma.permission.findMany({
      where:{action:'read',roles:{some:{role:{name:{in:req.user!.roles as any}}}}},select:{module:true}
    });
    res.json({success:true,data:{admin,modules:permissions.map(p=>p.module)}});
  }catch(error){next(error);}
});

router.get('/auth/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user?.userId },
      include: { roles: { include: { role: true } } },
    });

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }

    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatar: user.avatar,
        roles: user.roles.map((ur) => ur.role.name),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/auth/logout', authenticate, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.user?.userId,refreshToken:req.user!.session },
      data: { refreshToken: null },
    });
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// 2. CLIENT MANAGEMENT MODULE
// ==========================================

const short = z.string().trim().max(250);
const title = short.min(1);
const optionalDate = z.string().pipe(z.coerce.date()).optional();
const optionalId = z.string().uuid().optional();
const clientInput = z.object({
  companyName:title,contactPerson:short,email:z.string().email().max(320),phone:short.optional(),
  website:z.string().max(2048).optional(),address:z.string().max(2000).optional(),city:short.optional(),
  state:short.optional(),country:short.optional(),postalCode:short.optional(),gstNumber:short.optional(),
  industry:short.optional(),notes:z.string().max(5000).optional(),status:z.nativeEnum(ClientStatus).optional()
}).strict();
const common = {description:z.string().max(10000).optional(),tags:z.array(short).max(100).optional(),
  estimatedHours:z.number().nonnegative().optional(),startDate:optionalDate};
const projectInput = z.object({...common,name:title,clientId:z.string().uuid(),managerId:optionalId,
  endDate:optionalDate,deadline:optionalDate,budget:z.number().nonnegative().optional(),
  status:z.nativeEnum(ProjectStatus).optional(),priority:z.nativeEnum(ProjectPriority).optional()
}).strict();
const taskInput = z.object({...common,title,projectId:z.string().uuid(),dueDate:optionalDate,
  assigneeId:optionalId,status:z.nativeEnum(TaskStatus).optional(),priority:z.nativeEnum(TaskPriority).optional()
}).strict();

router.get('/clients', authenticate, checkPermission('clients', 'read'), async (req, res, next) => {
  try {
    const clients = await prisma.client.findMany({
      where: { deletedAt: null },
      orderBy: { companyName: 'asc' },
    });
    res.json({ success: true, data: clients });
  } catch (error) {
    next(error);
  }
});

router.post('/clients', authenticate, checkPermission('clients', 'create'), async (req, res, next) => {
  try {
    const parsed = clientInput.safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid client input.'});
    const data = await prisma.$transaction(async tx => {
      const saved = await tx.client.create({data:parsed.data as Prisma.ClientUncheckedCreateInput});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'CREATE',entityType:'Client',
        entityId:saved.id,description:'Create client'}});
      return saved;
    });
    res.status(201).json({success:true,data});
  } catch(error) {next(error);}
});

router.get('/clients/:id', authenticate, checkPermission('clients', 'read'), async (req, res, next) => {
  try {
    const client = await prisma.client.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: { contacts: true, projects: true, invoices: true },
    });
    if (!client) {
      res.status(404).json({ success: false, message: 'Client not found.' });
      return;
    }
    res.json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
});

router.put('/clients/:id', authenticate, checkPermission('clients', 'update'), async (req, res, next) => {
  try {
    const parsed = clientInput.partial().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid client input.'});
    const data = await prisma.$transaction(async tx => {
      const saved = await tx.client.update({where:{id:req.params.id,deletedAt:null},data:parsed.data});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Client',
        entityId:saved.id,description:'Update client'}});
      return saved;
    });
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

router.delete('/clients/:id', authenticate, checkPermission('clients', 'delete'), async (req, res, next) => {
  try {
    const data = await prisma.$transaction(async tx => {
      const linked = await tx.client.findFirst({
        where:{id:req.params.id,deletedAt:null,OR:[{projects:{some:{deletedAt:null}}}, {invoices:{some:{deletedAt:null}}}, {payments:{some:{status:'PENDING'}}}]},
        select:{id:true}
      });
      if (linked) return null;
      const saved = await tx.client.update({where:{id:req.params.id,deletedAt:null},data:{deletedAt:new Date()}});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'DELETE',entityType:'Client',
        entityId:saved.id,description:'Delete client'}});
      return saved;
    },{isolationLevel:'Serializable'});
    if (!data) return void res.status(409).json({success:false,message:'Archive or reassign active linked records first.'});
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

// ==========================================
// 3. PROJECT MANAGEMENT MODULE
// ==========================================

router.get('/projects', authenticate, checkPermission('projects', 'read'), async (req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      where: { deletedAt: null },
      include: { client: true, manager: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: projects });
  } catch (error) {
    next(error);
  }
});

router.post('/projects', authenticate, checkPermission('projects', 'create'), async (req, res, next) => {
  try {
    const parsed = projectInput.safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid project input.'});
    const data = await prisma.$transaction(async tx => {
      if(parsed.data.clientId) await tx.client.findFirstOrThrow({where:{id:parsed.data.clientId,deletedAt:null}});
      const saved = await tx.project.create({data:parsed.data as Prisma.ProjectUncheckedCreateInput});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'CREATE',entityType:'Project',
        entityId:saved.id,description:'Create project'}});
      return saved;
    });
    res.status(201).json({success:true,data});
  } catch(error) {next(error);}
});

router.get('/projects/:id', authenticate, checkPermission('projects', 'read'), async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: { client: true, manager: { select: { id: true, firstName: true, lastName: true } }, members: { include: { user: { select: { id: true, firstName: true, lastName: true } } } }, milestones: true, tasks: true },
    });
    if (!project) {
      res.status(404).json({ success: false, message: 'Project not found.' });
      return;
    }
    res.json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
});

router.put('/projects/:id', authenticate, checkPermission('projects', 'update'), async (req, res, next) => {
  try {
    const parsed = projectInput.partial().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid project input.'});
    const data = await prisma.$transaction(async tx => {
      if(parsed.data.clientId) await tx.client.findFirstOrThrow({where:{id:parsed.data.clientId,deletedAt:null}});
      const saved = await tx.project.update({where:{id:req.params.id,deletedAt:null},data:parsed.data});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Project',
        entityId:saved.id,description:'Update project'}});
      return saved;
    });
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

router.delete('/projects/:id', authenticate, checkPermission('projects', 'delete'), async (req, res, next) => {
  try {
    const data = await prisma.$transaction(async tx => {
      const linked = await tx.project.findFirst({
        where:{id:req.params.id,deletedAt:null,OR:[{tasks:{some:{deletedAt:null}}}, {invoices:{some:{deletedAt:null}}}, {documents:{some:{deletedAt:null}}}]},
        select:{id:true}
      });
      if (linked) return null;
      const saved = await tx.project.update({where:{id:req.params.id,deletedAt:null},data:{deletedAt:new Date()}});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'DELETE',entityType:'Project',
        entityId:saved.id,description:'Delete project'}});
      return saved;
    },{isolationLevel:'Serializable'});
    if (!data) return void res.status(409).json({success:false,message:'Archive or reassign active linked records first.'});
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

// ==========================================
// 4. TASK MANAGEMENT MODULE
// ==========================================

router.get('/tasks', authenticate, checkPermission('tasks', 'read'), async (req, res, next) => {
  try {
    const tasks = await prisma.task.findMany({
      where: { deletedAt: null },
      include: { project: true, assignee: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ success: true, data: tasks });
  } catch (error) {
    next(error);
  }
});

router.post('/tasks', authenticate, checkPermission('tasks', 'create'), async (req, res, next) => {
  try {
    const parsed = taskInput.safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid task input.'});
    const data = await prisma.$transaction(async tx => {
      if(parsed.data.projectId) await tx.project.findFirstOrThrow({where:{id:parsed.data.projectId,deletedAt:null}});
      if(parsed.data.assigneeId) await tx.user.findFirstOrThrow({where:{
        id:parsed.data.assigneeId,deletedAt:null,isActive:true,employee:{is:{deletedAt:null,status:'ACTIVE'}}
      },select:{id:true}});
      const saved = await tx.task.create({data:{...parsed.data,creatorId:req.user!.userId} as Prisma.TaskUncheckedCreateInput});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'CREATE',entityType:'Task',
        entityId:saved.id,description:'Create task'}});
      return saved;
    });
    res.status(201).json({success:true,data});
  } catch(error) {next(error);}
});

router.put('/tasks/:id', authenticate, checkPermission('tasks', 'update'), async (req, res, next) => {
  try {
    const parsed = taskInput.partial().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid task input.'});
    const data = await prisma.$transaction(async tx => {
      if(parsed.data.projectId) await tx.project.findFirstOrThrow({where:{id:parsed.data.projectId,deletedAt:null}});
      if(parsed.data.assigneeId) await tx.user.findFirstOrThrow({where:{
        id:parsed.data.assigneeId,deletedAt:null,isActive:true,employee:{is:{deletedAt:null,status:'ACTIVE'}}
      },select:{id:true}});
      const saved = await tx.task.update({where:{id:req.params.id,deletedAt:null},data:parsed.data});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Task',
        entityId:saved.id,description:'Update task'}});
      return saved;
    });
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

router.patch('/tasks/:id/status', authenticate, checkPermission('tasks', 'update'), async (req, res, next) => {
  try {
    const parsed = taskInput.pick({status:true}).required().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length)
      return void res.status(400).json({success:false,message:'Invalid task input.'});
    const data = await prisma.$transaction(async tx => {
      const saved = await tx.task.update({where:{id:req.params.id,deletedAt:null},data:parsed.data});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Task',
        entityId:saved.id,description:'Update task'}});
      return saved;
    });
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

router.delete('/tasks/:id', authenticate, checkPermission('tasks', 'delete'), async (req, res, next) => {
  try {
    const data = await prisma.$transaction(async tx => {
      const linked = await tx.task.findFirst({
        where:{id:req.params.id,deletedAt:null,OR:[{subtasks:{some:{deletedAt:null}}}]},
        select:{id:true}
      });
      if (linked) return null;
      const saved = await tx.task.update({where:{id:req.params.id,deletedAt:null},data:{deletedAt:new Date()}});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'DELETE',entityType:'Task',
        entityId:saved.id,description:'Delete task'}});
      return saved;
    },{isolationLevel:'Serializable'});
    if (!data) return void res.status(409).json({success:false,message:'Archive or reassign active linked records first.'});
    res.status(200).json({success:true,data});
  } catch(error) {next(error);}
});

// ==========================================
// 5. INVOICE MANAGEMENT MODULE
// ==========================================

router.get('/invoices', authenticate, checkPermission('invoices', 'read'), async (req, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { deletedAt: null },
      include: { client: true, project: true },
      orderBy: { invoiceNumber: 'desc' },
    });
    res.json({ success: true, data: invoices });
  } catch (error) {
    next(error);
  }
});

const dateInput = z.string().pipe(z.coerce.date());
const money = z.number().finite().nonnegative().max(9999999999999.99).multipleOf(0.01);
const rate=z.number().finite().min(0).max(100).multipleOf(0.01).default(0);
function calculateInvoice(subtotal:number,discountRate=0,taxRate=0){
  const gross=new Prisma.Decimal(subtotal);
  const discountAmount=gross.mul(discountRate).div(100).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);
  const net=gross.minus(discountAmount);
  const taxAmount=net.mul(taxRate).div(100).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);
  return {discountAmount,taxAmount,totalAmount:net.plus(taxAmount)};
}
const invoiceInput = z.object({
  invoiceNumber: z.string().trim().min(1).max(100), clientId: z.string().uuid(),
  projectId: z.string().uuid().optional(), issueDate: dateInput, dueDate: dateInput,
  discountRate:rate,taxRate:rate,subtotal: money, totalAmount: money, paidAmount: z.literal(0).optional(),
  status: z.enum(['DRAFT','SENT']).optional(), currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  notes: z.string().max(5000).optional(),
  items: z.array(z.object({ description: z.string().min(1).max(1000), quantity: z.number().positive(),
    unitPrice: money, totalPrice: money }).strict()).min(1).max(500)
}).strict().refine(v => v.dueDate >= v.issueDate && calculateInvoice(v.subtotal,v.discountRate,v.taxRate).totalAmount.eq(v.totalAmount) &&
  v.items.every(x => new Prisma.Decimal(x.quantity).mul(x.unitPrice).toDecimalPlaces(2).eq(x.totalPrice)) &&
  v.items.reduce((sum,x) => sum.plus(x.totalPrice),new Prisma.Decimal(0)).eq(v.subtotal));

router.post('/invoices', authenticate, checkPermission('invoices','create'), async (req,res,next) => {
  try {
    const parsed = invoiceInput.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ success:false, message:'Invalid invoice dates, items or totals.' });
    const { items, ...fields } = parsed.data;
    const data = await prisma.$transaction(async tx => {
      await tx.client.findFirstOrThrow({where:{id:fields.clientId, deletedAt:null}});
      if (fields.projectId) await tx.project.findFirstOrThrow({where:{id:fields.projectId, clientId:fields.clientId, deletedAt:null}});
      const invoice = await tx.invoice.create({data:{...fields,...calculateInvoice(fields.subtotal,fields.discountRate,fields.taxRate),items:{create:items}} as Prisma.InvoiceUncheckedCreateInput,include:{items:true}});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'CREATE',entityType:'Invoice',entityId:invoice.id,description:'Created invoice'}});
      return invoice;
    });
    res.status(201).json({success:true,data});
  } catch(error) { next(error); }
});

router.put('/invoices/:id', authenticate, checkPermission('invoices','update'), changeInvoice);
router.delete('/invoices/:id', authenticate, checkPermission('invoices','delete'), changeInvoice);
async function changeInvoice(req: import('express').Request,res: import('express').Response,next: import('express').NextFunction) {
  try {
    const cancel = req.method === 'DELETE';
    const due = cancel ? null : dateInput.safeParse(req.body?.dueDate);
    if (due && !due.success) return void res.status(400).json({success:false,message:'Invalid due date.'});
    const data = await prisma.$transaction(async tx => {
      const invoice = await tx.invoice.update({
        where:{id:req.params.id,deletedAt:null,paidAmount:0,status:{in:['DRAFT','SENT','VIEWED','OVERDUE']},
          payments:{none:{status:{in:['COMPLETED','PENDING']}}}, ...(due?.success ? {issueDate:{lte:due.data}} : {})},
        data:due?.success ? {dueDate:due.data} : {status:'CANCELLED'}
      });
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Invoice',entityId:invoice.id,
        description:cancel ? 'Cancelled invoice' : 'Changed invoice due date'}});
      return invoice;
    },{isolationLevel:'Serializable'});
    res.json({success:true,data});
  } catch(error) {
    if (['P2025','P2034'].includes(error.code)) res.status(409).json({success:false,message:'Invoice cannot be changed.'});
    else next(error);
  }
}

router.get('/invoices/:id/pdf', authenticate, checkPermission('invoices', 'read'), async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: { client: true, items: true },
    });

    if (!invoice) {
      res.status(404).json({ success: false, message: 'Invoice not found.' });
      return;
    }

    const profile=await prisma.setting.findUnique({where:{id:profileId}});
    const seller=profile?companyProfile.parse(JSON.parse(profile.value)):undefined;
    const doc = generateInvoicePDF(invoice as any,seller);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Invoice-${invoice.id}.pdf`);
    doc.pipe(res);
  } catch (error) {
    next(error);
  }
});

// ==========================================
// 6. PAYMENTS MODULE
// ==========================================

router.get('/payments', authenticate, checkPermission('payments', 'read'), async (req, res, next) => {
  try {
    const payments = await prisma.payment.findMany({
      include: { client: true, invoice: true, reversal:{select:{createdAt:true}} },
      orderBy: { paymentDate: 'desc' },
    });
    res.json({ success: true, data: payments });
  } catch (error) {
    next(error);
  }
});

router.post('/payments', authenticate, checkPermission('payments', 'create'), async (req, res, next) => {
  try {
    const parsed = z.object({
      clientId: z.string().uuid(), invoiceId: z.string().uuid().optional(),
      transactionId: z.string().trim().min(1).max(150),
      amount: z.union([z.number(), z.string()]).transform(String)
        .pipe(z.string().regex(/^\d{1,13}(\.\d{1,2})?$/).refine(v => Number(v) > 0)),
      currency: z.string().regex(/^[A-Z]{3}$/).default('INR'),
      method: z.nativeEnum(PaymentMethod), paymentDate: z.string().pipe(z.coerce.date()),
      status: z.enum(['PENDING','COMPLETED']).default('PENDING'),
      reference: z.string().max(250).optional(), notes: z.string().max(4000).optional()
    }).strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid payment details or transaction ID.' });
      return;
    }
    const data = parsed.data;
    const conflict = new Error('Payment conflict');
    const payment = await prisma.$transaction(async tx => {
      await tx.client.findFirstOrThrow({ where: { id: data.clientId, deletedAt: null } });
      let initialStatus:string|undefined;
      if (data.invoiceId) {
        const where: Prisma.InvoiceWhereUniqueInput = { id: data.invoiceId, clientId: data.clientId, currency: data.currency,
          deletedAt: null, status: { notIn: ['CANCELLED','REFUNDED','PAID'] } };
        if (data.status === 'COMPLETED') {
          const previous=await tx.invoice.findUniqueOrThrow({where,select:{status:true,paidAmount:true}});
          if(previous.paidAmount.isZero())initialStatus=previous.status;
          // UPDATE locks the row. Throwing rolls back the increment on excess or duplicate.
          const invoice = await tx.invoice.update({ where, data: { paidAmount: { increment: data.amount } } });
          if (invoice.paidAmount.gt(invoice.totalAmount)) throw conflict;
          await tx.invoice.update({ where: { id: invoice.id }, data: {
            status: invoice.paidAmount.eq(invoice.totalAmount) ? 'PAID' : 'PARTIALLY_PAID'
          } });
        } else await tx.invoice.findFirstOrThrow({ where });
      }
      const saved = await tx.payment.create({ data: data as Prisma.PaymentUncheckedCreateInput });
      await tx.activityLog.create({ data: { userId: req.user!.userId, action: 'CREATE',
        entityType: 'Payment', entityId: saved.id, metadata:initialStatus?{initialStatus}:undefined, description: 'Recorded payment' } });
      return saved;
    }).catch(error => {
      if (error === conflict || ['P2002','P2025'].includes(error.code)) return null;
      throw error;
    });
    if (!payment) {
      res.status(409).json({ success: false, message: 'Duplicate transaction or incompatible invoice, client or balance.' });
      return;
    }
    res.status(201).json({ success: true, data: payment });
  } catch (error) { next(error); }
});

// ==========================================
// 7. EMPLOYEE MANAGEMENT MODULE
// ==========================================

// Bookkeeping correction only. Never initiates a transfer or processor refund.
router.post('/payments/:id/reverse',authenticate,checkRole(['SUPER_ADMIN']),async(req,res,next)=>{
  try{
    const input=z.object({reason:z.string().trim().min(1).max(500)}).strict().safeParse(req.body);
    if(!input.success)return void res.status(400).json({success:false,message:'A reversal reason is required.'});
    const userId=req.user!.userId;
    const paymentId=req.params.id;
    const conflict=new Error('Payment cannot be reversed');
    const result=await prisma.$transaction(async tx=>{
      const payment=await tx.payment.update({where:{id:paymentId,status:'COMPLETED'},data:{status:'CANCELLED'}});
      if(payment.invoiceId){
        const inv=await tx.invoice.findFirstOrThrow({where:{id:payment.invoiceId,clientId:payment.clientId,
          currency:payment.currency,deletedAt:null,status:{in:['PAID','PARTIALLY_PAID','OVERDUE']}}});
        const balance=inv.paidAmount.minus(payment.amount);
        if(balance.isNegative())throw conflict;
        const live=await tx.payment.findMany({where:{invoiceId:inv.id,status:'COMPLETED'},select:{amount:true,currency:true}});
        if(live.some(row=>row.currency!==inv.currency) ||
          !live.reduce((sum,row)=>sum.plus(row.amount),new Prisma.Decimal(0)).eq(balance))throw conflict;
        const day=(d:Date)=>d.toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
        let status:'PARTIALLY_PAID'|'OVERDUE'|'SENT'|'DRAFT'|'VIEWED'='PARTIALLY_PAID';
        if(balance.isZero()){
          const history=await tx.payment.findMany({where:{invoiceId:inv.id},select:{id:true}});
          const prior=await tx.activityLog.findFirst({where:{entityType:'Payment',entityId:{in:history.map(p=>p.id)},
            action:'CREATE',metadata:{path:['initialStatus'],not:Prisma.AnyNull}},orderBy:{createdAt:'desc'},select:{metadata:true}});
          const original=(prior?.metadata as {initialStatus?:string}|null)?.initialStatus;
          status=original==='DRAFT'?'DRAFT':day(inv.dueDate)<day(new Date())?'OVERDUE':original==='VIEWED'?'VIEWED':'SENT';
        }
        await tx.invoice.update({where:{id:inv.id},data:{paidAmount:balance,status}});
        await tx.activityLog.create({data:{userId,action:'UPDATE',entityType:'Invoice',entityId:inv.id,
          description:'Recalculated invoice after payment reversal',oldValues:{status:inv.status,paid:inv.paidAmount.toString()},
          newValues:{status,paid:balance.toString(),paymentId}}});
      }
      await tx.paymentReversal.create({data:{paymentId,userId,reason:input.data.reason}});
      await tx.activityLog.create({data:{userId,action:'STATUS_CHANGE',entityType:'Payment',entityId:paymentId,
        description:'Full payment reversal recorded',oldValues:{status:'COMPLETED'},newValues:{status:'CANCELLED'}}});
      return {paymentId,status:'CANCELLED'};
    },{isolationLevel:'Serializable'}).catch(error=>{
      if(error===conflict||['P2025','P2034','P2002'].includes(error.code))return null;
      throw error;
    });
    if(!result)return void res.status(409).json({success:false,message:'Payment already changed or invoice requires reconciliation.'});
    res.json({success:true,data:result});
  }catch(error){next(error);}
});

const employeeFields = z.object({
  firstName:z.string().trim().min(1).max(100), lastName:z.string().trim().min(1).max(100),
  email:z.string().email(), phone:z.string().max(40).optional(), department:z.string().max(120).optional(),
  designation:z.string().max(120).optional(), joiningDate:dateInput, salary:money.optional(),
  address:z.string().max(500).optional(), city:z.string().max(100).optional(), state:z.string().max(100).optional()
}).strict();
const publicEmployee = {userId:true,id:true,employeeId:true,firstName:true,lastName:true,email:true,phone:true,
  department:true,designation:true,joiningDate:true,status:true,createdAt:true,city:true,state:true,address:true};
router.get('/employees', authenticate, checkPermission('employees','read'), async (req,res,next) => {
  try {
    const data = await prisma.employee.findMany({where:{deletedAt:null},select:{...publicEmployee,
      salary:req.user!.roles.some(role => ['SUPER_ADMIN','ADMIN'].includes(role))},orderBy:{firstName:'asc'}});
    res.json({success:true,data});
  } catch(error) { next(error); }
});
router.post('/employees',authenticate,checkPermission('employees','create'),saveEmployee);
router.put('/employees/:id',authenticate,checkPermission('employees','update'),saveEmployee);
router.delete('/employees/:id',authenticate,checkPermission('employees','delete'),saveEmployee);
async function saveEmployee(req: import('express').Request,res: import('express').Response,next: import('express').NextFunction) {
  try {
    const create = req.method === 'POST', archive = req.method === 'DELETE';
    const parsed = create ? employeeFields.extend({employeeId:z.string().trim().min(1).max(100),status:z.literal('ACTIVE').optional()}).safeParse(req.body)
      : employeeFields.omit({salary:true}).partial().safeParse(archive ? {} : req.body);
    if (!parsed.success || (!archive && !Object.keys(parsed.data).length))
      return void res.status(400).json({success:false,message:'Invalid employee details.'});
    const data = await prisma.$transaction(async tx => {
      const employee = create ? await tx.employee.create({data:parsed.data as Prisma.EmployeeUncheckedCreateInput,select:publicEmployee})
        : await tx.employee.update({where:{id:req.params.id,deletedAt:null},data:archive ? {deletedAt:new Date()} : parsed.data,select:publicEmployee});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:create?'CREATE':archive?'DELETE':'UPDATE',
        entityType:'Employee',entityId:employee.id,description:archive?'Archived employee':'Saved employee'}});
      return employee;
    });
    res.status(create?201:200).json({success:true,data});
  } catch(error) { next(error); }
}

// ==========================================
// 8. DOCUMENT MANAGEMENT MODULE
// ==========================================

const docSelect = {id:true,name:true,type:true,mimeType:true,size:true,version:true,parentId:true,projectId:true,
  uploadedById:true,createdAt:true,updatedAt:true,uploadedBy:{select:{firstName:true,lastName:true}}};
const docFields=z.object({name:title.optional(),parentId:optionalId,projectId:optionalId}).strict();
router.get('/documents', authenticate, checkPermission('documents','read'), async(req,res,next)=>{
  try {
    const projectId=optionalId.safeParse(req.query.projectId);
    if (!projectId.success) return void res.status(400).json({success:false});
    const data=await prisma.document.findMany({where:{deletedAt:null,projectId:projectId.data},select:docSelect,orderBy:{name:'asc'}});
    res.json({success:true,data});
  }catch(error){next(error);}
});
router.post('/documents/folder',authenticate,checkPermission('documents','create'),saveDocument);
router.post('/documents/upload',authenticate,checkPermission('documents','create'),upload.single('file') as any,saveDocument);
router.post('/documents/:id/versions',authenticate,checkPermission('documents','update'),upload.single('file') as any,saveDocument);
async function saveDocument(req:import('express').Request,res:import('express').Response,next:import('express').NextFunction){
  const file=req.file;
  let committed=false;
  try {
    const fields=docFields.safeParse(req.body);
    const folder=req.route.path==='/documents/folder';
    const mimeType=file && await fileType(file);
    if(!fields.success || (folder ? !fields.data.name : !mimeType))
      return void res.status(400).json({success:false,message:'Invalid file or folder.'});
    let {parentId,projectId,name}=fields.data;
    const uploadedById=req.user!.userId;
    const data=await prisma.$transaction(async tx=>{
      if(parentId){
        const parent=await tx.document.findFirstOrThrow({where:{id:parentId,type:'FOLDER',deletedAt:null}});
        if(projectId && projectId!==parent.projectId)throw Object.assign(new Error('Project mismatch'),{statusCode:409});
        projectId=parent.projectId??undefined;
      }
      if(projectId) await tx.project.findFirstOrThrow({where:{id:projectId,deletedAt:null}});
      const metadata=file?{size:BigInt(file.size),url:file.path,mimeType}:{};
      const doc=req.params.id
        ?await tx.document.update({where:{id:req.params.id,type:'FILE',deletedAt:null,mimeType},data:{...metadata,version:{increment:1}},select:docSelect})
        :await tx.document.create({data:{...metadata,name:name||path.basename(file.originalname),parentId,projectId,uploadedById,type:folder?'FOLDER':'FILE'},select:docSelect});
      if(file) await tx.documentVersion.create({data:{documentId:doc.id,version:doc.version,url:file.path,size:BigInt(file.size),uploadedById}});
      await tx.activityLog.create({data:{userId:uploadedById,action:req.params.id?'UPDATE':'CREATE',entityType:'Document',entityId:doc.id,description:'Saved document'}});
      return doc;
    },{isolationLevel:'Serializable'});
    committed=true;
    res.status(201).json({success:true,data});
  }catch(error){next(error);}
  finally {
    if(file && !committed) await fs.promises.unlink(file.path).catch(()=>console.error('Upload cleanup failed'));
  }
}

router.get('/documents/:id/download', authenticate, checkPermission('documents', 'read'), async (req, res, next) => {
  try {
    const doc = await prisma.document.findFirst({ where: { id: req.params.id, deletedAt: null, type: 'FILE' } });
    const root = await fs.promises.realpath(process.env.UPLOAD_DIR || './uploads');
    const file = doc?.url && await fs.promises.realpath(doc.url).catch(() => null);
    if (!file || path.dirname(file) !== root) {
      res.status(404).json({ success: false, message: 'Document unavailable.' });
      return;
    }
    res.set('Cache-Control', 'private, no-store');
    res.type('application/octet-stream').download(file, path.basename(doc.name));
  } catch (error) { next(error); }
});

router.patch('/documents/:id',authenticate,checkPermission('documents','read'),checkPermission('documents','update'),async(req,res,next)=>{
  try {
    const input=z.object({name:z.string().trim().min(1).max(200).refine(v=>!/[\\/\x00-\x1F]/.test(v)&&v!=='.'&&v!=='..'),
      parentId:z.string().uuid().nullable()}).strict().safeParse(req.body);
    if(!input.success)return void res.status(400).json({success:false,message:'Invalid name or folder.'});
    const {name,parentId}=input.data;
    const saved=await prisma.$transaction(async tx=>{
      const current=await tx.document.findFirstOrThrow({where:{id:req.params.id,deletedAt:null}});
      if(current.type==='FILE' && path.extname(name).toLowerCase()!==path.extname(current.name).toLowerCase())return null;
      const seen=new Set([current.id]);
      let cursor:string|null=parentId;
      while(cursor){
        if(seen.has(cursor))return null;
        seen.add(cursor);
        const folder:{parentId:string|null}|null=await tx.document.findFirst({where:{id:cursor,type:'FOLDER',
          projectId:current.projectId,deletedAt:null},select:{parentId:true}});
        if(!folder)return null;
        cursor=folder.parentId;
      }
      const row=await tx.document.update({where:{id:current.id,deletedAt:null},data:{name,parentId},select:docSelect});
      await tx.activityLog.create({data:{userId:req.user!.userId,action:'UPDATE',entityType:'Document',entityId:row.id,
        description:'Changed document name or folder'}});
      return row;
    },{isolationLevel:'Serializable'});
    if(!saved)return void res.status(409).json({success:false,message:'Keep the file extension and choose a valid folder in this project.'});
    res.json({success:true,data:saved});
  }catch(error){next(error);}
});

router.delete('/documents/:id', authenticate, checkPermission('documents', 'delete'), async (req, res, next) => {
  try {
    await prisma.$transaction([
      prisma.document.update({where:{id:req.params.id,deletedAt:null,children:{none:{deletedAt:null}}},data:{deletedAt:new Date()}}),
      prisma.activityLog.create({data:{userId:req.user!.userId,action:'DELETE',entityType:'Document',entityId:req.params.id,description:'Archived document'}})
    ],{isolationLevel:'Serializable'});
    res.json({ success: true, message: 'Document deleted successfully.' });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// 9. CALENDAR MODULE
// ==========================================

router.get('/calendar', authenticate, async (req, res, next) => {
  try {
    const events = await prisma.calendarEvent.findMany({
      where: {
        deletedAt: null,
        OR: [{creatorId:req.user!.userId},{attendees:{some:{userId:req.user!.userId}}}]
      },
      include: { creator: { select: { id: true, firstName: true, lastName: true } }, attendees: { include: { user: { select: { id: true, firstName: true, lastName: true } } } } },
    });
    res.json({ success: true, data: events });
  } catch (error) {
    next(error);
  }
});

const eventInput = z.object({
  title: z.string().trim().min(1).max(250), description: z.string().max(5000).optional(),
  type: z.nativeEnum(EventType).optional(), startTime: z.string().pipe(z.coerce.date()),
  endTime: z.string().pipe(z.coerce.date()), isAllDay: z.boolean().optional(),
  location: z.string().max(500).optional(), color: z.string().max(40).optional()
}).strict().refine(e => e.endTime > e.startTime);

router.post('/calendar', authenticate, saveEvent);
router.put('/calendar/:id', authenticate, saveEvent);
router.delete('/calendar/:id', authenticate, saveEvent);

async function saveEvent(req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) {
  try {
    const remove = req.method === 'DELETE';
    const create = req.method === 'POST';
    const input = remove ? null : eventInput.safeParse(req.body);
    if (input && !input.success) {
      res.status(400).json({ success: false, message: 'Invalid event or time range.' });
      return;
    }
    const fields = input?.success ? input.data : { deletedAt: new Date() };
    const creatorId = req.user!.userId;
    const data = await prisma.$transaction(async tx => {
      const event = create
        ? await tx.calendarEvent.create({ data: { ...fields, creatorId } as Prisma.CalendarEventUncheckedCreateInput })
        : await tx.calendarEvent.update({ where: { id: req.params.id, creatorId, deletedAt: null }, data: fields });
      await tx.activityLog.create({ data: { userId: creatorId, action: create ? 'CREATE' : remove ? 'DELETE' : 'UPDATE',
        entityType: 'CalendarEvent', entityId: event.id, description: 'Calendar event change' } });
      return event;
    });
    res.status(create ? 201 : 200).json({ success: true, data });
  } catch (error) {
    if (error.code === 'P2025') res.status(404).json({ success: false, message: 'Event unavailable.' });
    else next(error);
  }
}

// ==========================================
// 10. NOTIFICATIONS MODULE
// ==========================================

router.get('/notifications', authenticate, async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: notifications });
  } catch (error) {
    next(error);
  }
});

router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
  try {
    const notification = await prisma.notification.update({
      where: { id: req.params.id, userId: req.user!.userId },
      data: { isRead: true, readAt: new Date() },
    });
    res.json({ success: true, data: notification });
  } catch (error) {
    next(error);
  }
});

router.patch('/notifications/read-all', authenticate, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// 11. DASHBOARD & SYSTEM
// ==========================================

router.get('/dashboard/stats', authenticate,
  checkPermission('clients','read'), checkPermission('projects','read'),
  checkPermission('invoices','read'), checkPermission('payments','read'), async (req, res, next) => {
  try {
    const range=z.object({from:z.string().date(),to:z.string().date()}).refine(r=>r.from<=r.to).safeParse(req.query);
    const filtered=req.query.from!==undefined || req.query.to!==undefined;
    if(filtered && !range.success) return void res.status(400).json({success:false,message:'Invalid reporting period'});
    const period=range.success ? {
      gte:new Date(range.data.from+'T00:00:00+05:30'),
      lt:new Date(Date.parse(range.data.to+'T00:00:00+05:30')+86400000)
    } : undefined;
    const [clientsCount, projectsCount, invoicesCount, pendingPayments] = await Promise.all([
      prisma.client.count({ where: { createdAt:period, deletedAt: null } }),
      prisma.project.count({ where: { createdAt:period, deletedAt: null, status: 'IN_PROGRESS' } }),
      prisma.invoice.count({ where: { issueDate:period, deletedAt: null } }),
      prisma.invoice.aggregate({
        where: { issueDate:period, currency:'INR', status: { in: ['SENT', 'VIEWED', 'PARTIALLY_PAID', 'OVERDUE'] }, deletedAt: null },
        _sum: { totalAmount: true, paidAmount: true },
      }),
    ]);

    const totalRevenue = await prisma.payment.aggregate({
      where: { paymentDate:period, currency:'INR', status: 'COMPLETED' },
      _sum: { amount: true },
    });

    const pendingSum = Number(new Prisma.Decimal(pendingPayments._sum.totalAmount ?? 0).minus(pendingPayments._sum.paidAmount ?? 0));

    res.json({
      success: true,
      data: {
        totalClients: clientsCount,
        activeProjects: projectsCount,
        totalInvoices: invoicesCount,
        pendingPayments: pendingSum,
        totalRevenue: Number(totalRevenue._sum.amount) || 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/activities', authenticate, checkPermission('settings', 'read'), async (req, res, next) => {
  try {
    const logs = await prisma.activityLog.findMany({
      include: { user: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: logs });
  } catch (error) {
    next(error);
  }
});

export default router;
