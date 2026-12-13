import {localTime} from '../features/calendar/dates';
import api from './api';
import type {
  Activity,
  CalendarEvent,
  Client,
  CompanySettings,
  DashboardChartData,
  DashboardStats,
  Document,
  Employee,
  Invoice,
  Milestone,
  Notification,
  Payment,
  Project,
  ProjectReport,
  RecentProject,
  RevenueReport,

  Task,
  TaskReport,
  User,
} from '@/types';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
};

const unwrap = <T>(response: { data: ApiEnvelope<T> }) => {
  if (!response.data.success) throw new Error(response.data.message || 'Request failed');
  return response.data.data;
};

async function download(path: string, name: string) {
  const response = await api.get<Blob>(path,{responseType:'blob'});
  if (!['application/octet-stream','application/pdf'].includes(response.data.type.split(';')[0]))
    throw new Error('Unexpected download response');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(response.data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

const toIsoDate = (value?: string | Date | null) => {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
};

const numberValue = (value: unknown) => Number(value ?? 0);

const lowerEnum = (value?: string | null) => (value || '').toLowerCase();

const toApiEnum = (value?: string | null) => (value || '').toUpperCase();

const toApiTaskStatus = (status?: string | null) => {
  const map: Record<string, string> = {
    pending: 'TODO',
    in_progress: 'IN_PROGRESS',
    review: 'IN_REVIEW',
    completed: 'COMPLETED',
  };
  return map[status || ''] || toApiEnum(status);
};

const fromApiTaskStatus = (status?: string | null): Task['status'] => {
  const map: Record<string, Task['status']> = {
    TODO: 'pending',
    IN_PROGRESS: 'in_progress',
    IN_REVIEW: 'review',
    COMPLETED: 'completed',
  };
  return map[status || ''] || 'pending';
};

const toApiClientStatus = (status?: string | null) => {
  const map: Record<string, string> = {
    active: 'ACTIVE',
    inactive: 'INACTIVE',
    lead: 'PROSPECT',
  };
  return map[status || ''] || toApiEnum(status);
};

const fromApiClientStatus = (status?: string | null): Client['status'] => {
  const map: Record<string, Client['status']> = {
    ACTIVE: 'active',
    INACTIVE: 'inactive',
    BLOCKED: 'inactive',
    PROSPECT: 'lead',
  };
  return map[status || ''] || 'active';
};

const fromApiProjectStatus = (status?: string | null): Project['status'] => {
  const map: Record<string, Project['status']> = {
    PLANNING: 'planning',
    IN_PROGRESS: 'in_progress',
    ON_HOLD: 'on_hold',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
  };
  return map[status || ''] || 'planning';
};

const fromApiInvoiceStatus = (status?: string | null): Invoice['status'] => {
  const map: Record<string, Invoice['status']> = {
    DRAFT: 'draft',
    SENT: 'sent',
    VIEWED: 'viewed',
    PAID: 'paid',
    PARTIALLY_PAID: 'partially_paid',
    OVERDUE: 'overdue',
    CANCELLED: 'cancelled',
    REFUNDED: 'refunded',
    PENDING: 'sent',
  };
  return map[status || ''] || 'draft';
};

const toApiPaymentMethod = (method?: string | null) => {
  const map: Record<string, string> = {
    bank_transfer: 'BANK_TRANSFER',
    upi: 'UPI',
    credit_card: 'CARD',
    cash: 'CASH',
    cheque: 'CHEQUE',
  };
  return map[method || ''] || toApiEnum(method);
};

const fromApiPaymentMethod = (method?: string | null): Payment['method'] => {
  const map: Record<string, Payment['method']> = {
    BANK_TRANSFER: 'bank_transfer',
    UPI: 'upi',
    CARD: 'credit_card',
    CASH: 'cash',
    CHEQUE: 'cheque',
  };
  return map[method || ''] || 'bank_transfer';
};

const mapUser = (user: any): User => {
  const role = (user.role || user.roles?.[0] || 'employee').toLowerCase();
  return {
    id: user.id,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    email: user.email || '',
    role,
    avatar: user.avatar || '',
    phone: user.phone || '',
    department: user.department || '',
    isActive: user.isActive ?? true,
    createdAt: toIsoDate(user.createdAt),
    updatedAt: toIsoDate(user.updatedAt),
  } as User;
};

const mapClient = (client: any): Client => ({
  id: client.id,
  name: client.name || client.companyName || '',
  email: client.email || '',
  phone: client.phone || '',
  company: client.company || client.companyName || '',
  industry: client.industry || '',
  website: client.website || '',
  address: client.address || '',
  city: client.city || '',
  state: client.state || '',
  country: client.country || 'India',
  pincode: client.pincode || client.postalCode || '',
  gstNumber: client.gstNumber || '',
  contactPerson: client.contactPerson || '',
  status: fromApiClientStatus(client.status),
  totalProjects: client._count?.projects || client.projects?.length || 0,
  totalRevenue: numberValue(client.totalRevenue),
  notes: client.notes || '',
  createdAt: toIsoDate(client.createdAt),
  updatedAt: toIsoDate(client.updatedAt),
});

const clientPayload = (data: Partial<Client>) => ({
  companyName: data.company || data.name,
  contactPerson: data.contactPerson || '',
  email: data.email,
  phone: data.phone || undefined,
  website: data.website || undefined,
  address: data.address || undefined,
  city: data.city || undefined,
  state: data.state || undefined,
  country: data.country || 'India',
  postalCode: data.pincode || undefined,
  gstNumber: data.gstNumber || undefined,
  industry: data.industry || undefined,
  status: toApiClientStatus(data.status || 'active'),
  notes: data.notes || undefined,
});

const mapProject = (project: any): Project => ({
  id: project.id,
  name: project.name || '',
  description: project.description || '',
  clientId: project.clientId || '',
  clientName: project.clientName || project.client?.companyName || '',
  status: fromApiProjectStatus(project.status),
  priority: lowerEnum(project.priority || 'MEDIUM') as Project['priority'],
  startDate: toIsoDate(project.startDate),
  endDate: toIsoDate(project.endDate),
  deadline: toIsoDate(project.deadline || project.endDate),
  budget: numberValue(project.budget),
  spent: numberValue(project.spent),
  progress: numberValue(project.progress),
  teamMembers: project.members?.map((member: any) => member.userId) || project.teamMembers || [],
  managerId: project.managerId || '',
  managerName: project.managerName || [project.manager?.firstName, project.manager?.lastName].filter(Boolean).join(' '),
  tags: project.tags || [],
  createdAt: toIsoDate(project.createdAt),
  updatedAt: toIsoDate(project.updatedAt),
});

const resolveClientId = async (clientName?: string, clientId?: string) => {
  if (clientId) return clientId;
  const clients = await clientService.getAll();
  const normalized = (clientName || '').trim().toLowerCase();
  const matches = clients.filter((item) => item.company.toLowerCase() === normalized || item.name.toLowerCase() === normalized);
  if (matches.length !== 1) {
    throw new Error('Create the client first, then use the exact client name.');
  }
  return matches[0].id;
};

const resolveProjectId = async (projectName?: string, projectId?: string) => {
  if (projectId) return projectId;
  const projects = await projectService.getAll();
  const normalized = (projectName || '').trim().toLowerCase();
  const matches = projects.filter((item) => item.name.toLowerCase() === normalized);
  if (matches.length !== 1) {
    throw new Error('Create the project first, then use the exact project name.');
  }
  return matches[0].id;
};

const resolveInvoiceId = async (invoiceNumber?: string, invoiceId?: string) => {
  if (invoiceId) return invoiceId;
  if (!invoiceNumber) return undefined;
  const invoices = await invoiceService.getAll();
  const matches = invoices.filter(item => item.invoiceNumber.toLowerCase() === invoiceNumber.trim().toLowerCase());
  if (matches.length !== 1) throw new Error('Select a unique invoice');
  return matches[0].id;
};

const mapTask = (task: any): Task => ({
  id: task.id,
  title: task.title || '',
  description: task.description || '',
  projectId: task.projectId || '',
  projectName: task.projectName || task.project?.name || '',
  assigneeId: task.assigneeId || '',
  assigneeName: task.assigneeName || [task.assignee?.firstName, task.assignee?.lastName].filter(Boolean).join(' '),
  assigneeAvatar: task.assignee?.avatar || '',
  status: fromApiTaskStatus(task.status),
  priority: lowerEnum(task.priority || 'MEDIUM') as Task['priority'],
  dueDate: toIsoDate(task.dueDate),
  estimatedHours: numberValue(task.estimatedHours),
  loggedHours: numberValue(task.actualHours),
  tags: task.tags || [],
  comments: task.comments || [],
  createdAt: toIsoDate(task.createdAt),
  updatedAt: toIsoDate(task.updatedAt),
});

const mapInvoice = (invoice: any): Invoice => ({
  id: invoice.id,
  currency:invoice.currency,
  invoiceNumber: invoice.invoiceNumber || '',
  clientId: invoice.clientId || '',
  clientName: invoice.clientName || invoice.client?.companyName || '',
  clientEmail: invoice.clientEmail || invoice.client?.email || '',
  clientAddress: invoice.clientAddress || invoice.client?.address || '',
  clientGst: invoice.clientGst || invoice.client?.gstNumber || '',
  projectId: invoice.projectId || '',
  projectName: invoice.projectName || invoice.project?.name || '',
  status: fromApiInvoiceStatus(invoice.status),
  issueDate: toIsoDate(invoice.issueDate),
  dueDate: toIsoDate(invoice.dueDate),
  items: (invoice.items || []).map((item: any) => ({
    id: item.id,
    description: item.description,
    quantity: numberValue(item.quantity),
    rate: numberValue(item.rate ?? item.unitPrice),
    amount: numberValue(item.amount ?? item.totalPrice),
  })),
  subtotal: numberValue(invoice.subtotal),
  taxRate: numberValue(invoice.taxRate),
  taxAmount: numberValue(invoice.taxAmount),
  discountRate:numberValue(invoice.discountRate),
  discount: numberValue(invoice.discount ?? invoice.discountAmount),
  total: numberValue(invoice.total ?? invoice.totalAmount),
  paidAmount: numberValue(invoice.paidAmount),
  notes: invoice.notes || '',
  createdAt: toIsoDate(invoice.createdAt),
  updatedAt: toIsoDate(invoice.updatedAt),
});

const mapPayment = (payment: any): Payment => ({
  id: payment.id,
  invoiceId: payment.invoiceId || '',
  invoiceNumber: payment.invoiceNumber || payment.invoice?.invoiceNumber || '',
  clientId: payment.clientId || '',
  clientName: payment.clientName || payment.client?.companyName || '',
  amount: numberValue(payment.amount),
  currency:payment.currency,
  method: fromApiPaymentMethod(payment.method),
  status: payment.reversal?'reversed':lowerEnum(payment.status || 'PENDING') as Payment['status'],
  transactionId: payment.transactionId || payment.reference || '',
  date: localTime(payment.date || payment.paymentDate).slice(0,10),
  notes: payment.notes || '',
  createdAt: toIsoDate(payment.createdAt),
});

const mapEmployee = (employee: any): Employee => ({
  id: employee.id,
  userId:employee.userId,
  firstName: employee.firstName || '',
  lastName: employee.lastName || '',
  email: employee.email || '',
  phone: employee.phone || '',
  avatar: employee.avatar || '',
  department: employee.department || '',
  designation: employee.designation || '',
  role: lowerEnum(employee.role || 'EMPLOYEE') as Employee['role'],
  status: lowerEnum(employee.status || 'ACTIVE') === 'resigned' ? 'inactive' : (lowerEnum(employee.status || 'ACTIVE') as Employee['status']),
  joinDate: toIsoDate(employee.joinDate || employee.joiningDate),
  salary: numberValue(employee.salary),
  skills: employee.skills || [],
  address: employee.address || '',
  city: employee.city || '',
  state: employee.state || '',
  emergencyContact: employee.emergencyContact || '',
  projectCount: numberValue(employee.projectCount),
  taskCount: numberValue(employee.taskCount),
  createdAt: toIsoDate(employee.createdAt),
  updatedAt: toIsoDate(employee.updatedAt),
});

const mapDocument = (doc: any): Document => ({
  id: doc.id,
  projectId:doc.projectId || undefined,
  name: doc.name || '',
  type: lowerEnum(doc.type) === 'folder' ? 'folder' : 'file',
  mimeType: doc.mimeType || '',
  size: numberValue(doc.size),
  parentId: doc.parentId || undefined,
  path: doc.path || doc.url || '',
  uploadedBy: doc.uploadedById || '',
  uploadedByName: [doc.uploadedBy?.firstName, doc.uploadedBy?.lastName].filter(Boolean).join(' '),
  tags: doc.tags || [],
  createdAt: toIsoDate(doc.createdAt),
  updatedAt: toIsoDate(doc.updatedAt),
});

const mapCalendarEvent = (event: any): CalendarEvent => ({
  id: event.id,
  title: event.title || '',
  description: event.description || '',
  start: event.start || event.startTime || '',
  end: event.end || event.endTime || '',
  allDay: event.allDay ?? event.isAllDay ?? false,
  type: lowerEnum(event.type || 'MEETING') as CalendarEvent['type'],
  color: event.color || '#2563eb',
  attendees: event.attendees?.map((attendee: any) => attendee.userId) || [],
  location: event.location || '',
  createdBy: event.creatorId || '',
  createdAt: toIsoDate(event.createdAt),
});

const mapNotification = (notification: any): Notification => ({
  id: notification.id,
  title: notification.title || '',
  message: notification.message || '',
  type: lowerEnum(notification.type || 'INFO') as Notification['type'],
  category: lowerEnum(notification.category || notification.metadata?.category || 'system') as Notification['category'],
  read: notification.read ?? notification.isRead ?? false,
  actionUrl: notification.actionUrl || '',
  createdAt: notification.createdAt || '',
});

const mapActivity = (activity: any): Activity => ({
  id: activity.id,
  userId: activity.userId || '',
  userName: activity.userName || [activity.user?.firstName, activity.user?.lastName].filter(Boolean).join(' '),
  action: lowerEnum(activity.action || ''),
  entity: activity.entity || activity.entityType || '',
  entityId: activity.entityId || '',
  entityName: activity.entityName || '',
  details: activity.details || activity.description || '',
  timestamp: activity.timestamp || activity.createdAt || '',
});

export const authService = {
  login: async (data: { email: string; password: string }) => {
    const response = await api.post<ApiEnvelope<{ user: any; token: string; refreshToken?: string }>>('/auth/login', data);
    const auth = unwrap(response);
    return { user: mapUser(auth.user), token: auth.token, refreshToken: auth.refreshToken };
  },
  register: async (data: any) => {
    const response = await api.post<ApiEnvelope<{ user: any; token: string; refreshToken?: string }>>('/auth/register', data);
    const auth = unwrap(response);
    return { user: mapUser(auth.user), token: auth.token, refreshToken: auth.refreshToken };
  },
  forgotPassword: async (email:string) => unwrap(await api.post<ApiEnvelope<void>>('/auth/forgot-password',{email})),
  resetPassword: async (token:string,password:string) => unwrap(await api.post<ApiEnvelope<void>>('/auth/reset-password',{token,password})),
  getProfile: async () => mapUser(unwrap(await api.get<ApiEnvelope<any>>('/auth/me'))),
};

export const dashboardService = {
  getStats: async (params:{from:string,to:string}) => {
    const stats = unwrap(await api.get<ApiEnvelope<any>>('/dashboard/stats',{params}));
    return {
      totalClients: numberValue(stats.totalClients),
      totalRevenue:numberValue(stats.totalRevenue),
      clientsTrend: 0,
      activeProjects: numberValue(stats.activeProjects),
      projectsTrend: 0,
      totalInvoices: numberValue(stats.totalInvoices),
      invoicesTrend: 0,
      pendingPayments: numberValue(stats.pendingPayments),
      paymentsTrend: 0,
    };
  },
  getChartData: async ({from,to}:{from:string,to:string}): Promise<DashboardChartData> => {
    const [projects,tasks,payments]=await Promise.all(['projects','tasks','payments'].map(async path=>
      unwrap(await api.get<ApiEnvelope<any[]>>('/'+path))));
    const months:Record<string,number>={}, totals:Record<string,number>={}, statuses:Record<string,number>={};
    const within=(date:string)=>date>=from && date<=to;
    for(const project of projects){
      const day=localTime(project.createdAt).slice(0,10);
      if(within(day)) months[day]=(months[day]||0)+1;
    }
    for(const task of tasks){
      if(within(localTime(task.createdAt).slice(0,10))) statuses[task.status]=(statuses[task.status]||0)+1;
    }
    for(const payment of payments){
      const day=localTime(payment.paymentDate).slice(0,10);
      if(within(day) && payment.status==='COMPLETED' && payment.currency==='INR')
        totals[day]=(totals[day]||0)+Math.round(Number(payment.amount)*100);
    }
    return {
      projectsOverview:Object.entries(months).sort().map(([month,projects])=>({month,projects})),
      tasksOverview:Object.entries(statuses).map(([name,value],i)=>({name,value,color:['#2563eb','#10b981','#eab308','#f97316','#9333ea','#64748b'][i%6]})),
      revenueOverview:Object.entries(totals).sort().map(([month,revenue])=>({month,revenue:revenue/100}))
    };
  },
  getRecentProjects: async (): Promise<RecentProject[]> => {
    const projects = await projectService.getAll();
    return projects.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map((project) => ({
      id: project.id,
      name: project.name,
      client: project.clientName,
      progress: project.progress,
      deadline: project.deadline,
      status: project.status,
    }));
  },
  getRecentActivities: async () => (await activityService.getAll()).slice(0, 5),
};

export const clientService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/clients')).map(mapClient),
  getById: async (id: string) => mapClient(unwrap(await api.get<ApiEnvelope<any>>(`/clients/${id}`))),
  create: async (data: Partial<Client>) => mapClient(unwrap(await api.post<ApiEnvelope<any>>('/clients', clientPayload(data)))),
  update: async (id: string, data: Partial<Client>) =>
    mapClient(unwrap(await api.put<ApiEnvelope<any>>(`/clients/${id}`, clientPayload(data)))),
  delete: async (id: string) => unwrap(await api.delete<ApiEnvelope<{ success: true }>>(`/clients/${id}`)),
};

export const projectService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/projects')).map(mapProject),
  getById: async (id: string) => mapProject(unwrap(await api.get<ApiEnvelope<any>>(`/projects/${id}`))),
  create: async (data: Partial<Project>) => {
    const clientId = await resolveClientId(data.clientName, data.clientId);
    return mapProject(
      unwrap(
        await api.post<ApiEnvelope<any>>('/projects', {
          name: data.name,
          description: data.description,
          clientId,
          startDate: data.startDate || undefined,
          endDate: data.endDate || undefined,
          deadline: data.deadline || data.endDate || undefined,
          budget: data.budget,
          status: toApiEnum(data.status || 'planning'),
          priority: toApiEnum(data.priority || 'medium'),
          tags: data.tags || [],
        })
      )
    );
  },
  update: async (id: string, data: Partial<Project>) =>
    mapProject(
      unwrap(
        await api.put<ApiEnvelope<any>>(`/projects/${id}`, {
          ...data,
          status: data.status ? toApiEnum(data.status) : undefined,
          priority: data.priority ? toApiEnum(data.priority) : undefined,
        })
      )
    ),
  delete: async (id: string) => unwrap(await api.delete<ApiEnvelope<{ success: true }>>(`/projects/${id}`)),
  getMilestones: async (projectId: string): Promise<Milestone[]> => {
    const project = unwrap(await api.get<ApiEnvelope<any>>(`/projects/${projectId}`));
    return (project.milestones || []).map((milestone: any) => ({
      id: milestone.id,
      projectId: milestone.projectId,
      title: milestone.title,
      description: milestone.description || '',
      dueDate: toIsoDate(milestone.dueDate),
      status: lowerEnum(milestone.status || 'PENDING'),
      progress: milestone.status === 'COMPLETED' ? 100 : 0,
    }));
  },
};

export const taskService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/tasks')).map(mapTask),
  getById: async (id: string) => (await taskService.getAll()).find((task) => task.id === id),
  create: async (data: Partial<Task>) => {
    const projectId = await resolveProjectId(data.projectName, data.projectId);
    return mapTask(
      unwrap(
        await api.post<ApiEnvelope<any>>('/tasks', {
          title: data.title,
          description: data.description,
          assigneeId:data.assigneeId,
          projectId,
          dueDate: data.dueDate || undefined,
          priority: toApiEnum(data.priority || 'medium'),
          status: toApiTaskStatus(data.status || 'pending'),
          estimatedHours: data.estimatedHours,
          tags: data.tags || [],
        })
      )
    );
  },
  update: async (id: string, data: Partial<Task>) => {
    if (data.status && Object.keys(data).length === 1) {
      return mapTask(unwrap(await api.patch<ApiEnvelope<any>>(`/tasks/${id}/status`, { status: toApiTaskStatus(data.status) })));
    }
    return mapTask(
      unwrap(
        await api.put<ApiEnvelope<any>>(`/tasks/${id}`, {
          ...data,
          status: data.status ? toApiTaskStatus(data.status) : undefined,
          priority: data.priority ? toApiEnum(data.priority) : undefined,
        })
      )
    );
  },
  delete: async (id: string) => unwrap(await api.delete<ApiEnvelope<{ success: true }>>(`/tasks/${id}`)),
  getByProject: async (projectId: string) => (await taskService.getAll()).filter((task) => task.projectId === projectId),
};

export const invoiceService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/invoices')).map(mapInvoice),
  getById: async (id: string) => (await invoiceService.getAll()).find((invoice) => invoice.id === id),
  create: async (data: Partial<Invoice>) => {
    const clientId = await resolveClientId(data.clientName, data.clientId);
    const projectId = data.projectName ? await resolveProjectId(data.projectName, data.projectId) : data.projectId;
    const total = numberValue(data.total);
    const subtotal=data.subtotal??total;
    return mapInvoice(
      unwrap(
        await api.post<ApiEnvelope<any>>('/invoices', {
          invoiceNumber: data.invoiceNumber,
          clientId,
          projectId: projectId || undefined,
          issueDate: data.issueDate,
          dueDate: data.dueDate,
          subtotal,discountRate:data.discountRate??0,taxRate:data.taxRate??0,
          totalAmount: total,
          paidAmount: data.paidAmount || 0,
          status: toApiEnum(data.status || 'draft'),
          items: [
            {
              description: 'Invoice subtotal',
              quantity: 1,
              unitPrice: subtotal,
              totalPrice: subtotal,
            },
          ],
        })
      )
    );
  },
  update: async (id:string,dueDate:string) => unwrap(await api.put<ApiEnvelope<any>>('/invoices/'+id,{dueDate})),
  pdf: (id:string) => download('/invoices/'+id+'/pdf','invoice-'+id+'.pdf'),
  delete: async (id:string) => unwrap(await api.delete<ApiEnvelope<any>>('/invoices/'+id)),
};

export const paymentService = {
  reverse:async(id:string,reason:string)=>unwrap(await api.post<ApiEnvelope<any>>('/payments/'+id+'/reverse',{reason})),
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/payments')).map(mapPayment),
  getById: async (id: string) => (await paymentService.getAll()).find((payment) => payment.id === id),
  create: async (data: Partial<Payment>) => {
    const clientId = await resolveClientId(data.clientName, data.clientId);
    const invoiceId = await resolveInvoiceId(data.invoiceNumber, data.invoiceId);
    return mapPayment(
      unwrap(
        await api.post<ApiEnvelope<any>>('/payments', {
          clientId,
          invoiceId,
          transactionId: data.transactionId || undefined,
          amount: data.amount,
          paymentDate: data.date,
          method: toApiPaymentMethod(data.method || 'bank_transfer'),
          status: toApiEnum(data.status || 'completed'),
        })
      )
    );
  },
};

export const employeeService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/employees')).map(mapEmployee),
  getById: async (id: string) => (await employeeService.getAll()).find((employee) => employee.id === id),
  create: async (data: Partial<Employee>) =>
    mapEmployee(
      unwrap(
        await api.post<ApiEnvelope<any>>('/employees', {
          employeeId: `EMP-${Date.now()}`,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phone: data.phone || undefined,
          department: data.department || undefined,
          designation: data.designation || undefined,
          joiningDate: data.joinDate,
          salary: data.salary,
          status: toApiEnum(data.status || 'active'),
          address: data.address || undefined,
          city: data.city || undefined,
          state: data.state || undefined,
        })
      )
    ),
  update: async (id:string,fields:Partial<Employee>) => unwrap(await api.put<ApiEnvelope<any>>('/employees/'+id,fields)),
  delete: async (id:string) => unwrap(await api.delete<ApiEnvelope<any>>('/employees/'+id)),
};

export const documentService = {
  revise:async(id:string,name:string,parentId:string|null)=>unwrap(await api.patch<ApiEnvelope<any>>('/documents/'+id,{name,parentId})),
  preview:async(id:string)=>(await api.get<Blob>('/documents/'+id+'/download',{responseType:'blob'})).data,
  newVersion: async (id:string,data:FormData)=>unwrap(await api.post<ApiEnvelope<any>>('/documents/'+id+'/versions',data,{headers:{'Content-Type':'multipart/form-data'}})),
  download: (id:string,name:string) => download('/documents/'+id+'/download',name),
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/documents')).map(mapDocument),
  getByFolder: async (folderId?: string) => (await documentService.getAll()).filter((doc) => (folderId ? doc.parentId === folderId : !doc.parentId)),
  upload: async (data: any) => {
    if (data instanceof FormData) {
      return mapDocument(unwrap(await api.post<ApiEnvelope<any>>('/documents/upload', data, { headers: { 'Content-Type': 'multipart/form-data' } })));
    }
    return mapDocument(
      unwrap(
        await api.post<ApiEnvelope<any>>('/documents/folder', {
          name: data.name,
          parentId: data.parentId,
          projectId: data.projectId,
        })
      )
    );
  },
  createFolder: async (name: string, parentId?: string, projectId?: string) => {
    return documentService.upload({ name, parentId, projectId });
  },
  delete: async (id: string) => unwrap(await api.delete<ApiEnvelope<{ success: true }>>(`/documents/${id}`)),
};

export const calendarService = {
  getEvents: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/calendar')).map(mapCalendarEvent),
  getAll: async () => calendarService.getEvents(),
  createEvent: async (data: Partial<CalendarEvent>, id?:string) =>
    mapCalendarEvent(
      unwrap(
        await api.request<ApiEnvelope<any>>({url:id ? '/calendar/'+id : '/calendar', method:id?'put':'post',data:{
          title: data.title,
          description: data.description,
          type: toApiEnum(data.type || 'meeting'),
          startTime: new Date(data.start!).toISOString(),
          endTime: new Date(data.end!).toISOString(),
          isAllDay: data.allDay || false,
          location: data.location || undefined,
          color: data.color || undefined,
        }})
      )
    ),
  updateEvent: (id:string,data:Partial<CalendarEvent>) => calendarService.createEvent(data,id),
  deleteEvent: async (id:string) => unwrap(await api.delete<ApiEnvelope<any>>('/calendar/'+id)),
  create: async (data: Partial<CalendarEvent>) => calendarService.createEvent(data),
};

export const notificationService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/notifications')).map(mapNotification),
  markAsRead: async (id: string) => unwrap(await api.patch<ApiEnvelope<any>>(`/notifications/${id}/read`)),
  markAllRead: async () => unwrap(await api.patch<ApiEnvelope<any>>('/notifications/read-all')),
};

export const activityService = {
  getAll: async () => unwrap(await api.get<ApiEnvelope<any[]>>('/activities')).map(mapActivity),
};

export const reportService = {
  getRevenueReport: async (): Promise<RevenueReport> => {
    const [records,clients]=await Promise.all([paymentService.getAll(),clientService.getAll()]);
    const payments=records.filter(p=>p.status==='completed' && p.currency==='INR');
    const sum=(rows:Payment[])=>rows.reduce((n,p)=>n+Math.round(p.amount*100),0)/100;
    const totalRevenue=sum(payments);
    return {
      totalRevenue,
      monthlyRevenue: Object.entries(payments.reduce<Record<string,number>>((groups,p)=>{
        const month=p.date.slice(0,7);
        groups[month]=(groups[month]||0)+Math.round(p.amount*100);
        return groups;
      },{})).sort().map(([month,revenue])=>({month,revenue:revenue/100})),
      topClients: clients
        .map((client) => ({
          name: client.company,
          revenue: sum(payments.filter(p=>p.clientId===client.id)),
        }))
        .filter((client) => client.revenue > 0)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),
    };
  },
  getProjectReport: async (): Promise<ProjectReport> => {
    const projects = await projectService.getAll();
    const count = (status: Project['status']) => projects.filter((project) => project.status === status).length;
    return {
      total: projects.length,
      completed: count('completed'),
      inProgress: count('in_progress'),
      onHold: count('on_hold'),
      cancelled: count('cancelled'),
      statusBreakdown: ['planning', 'in_progress', 'on_hold', 'completed', 'cancelled'].map((status) => ({
        status,
        count: count(status as Project['status']),
      })),
      monthlyProjects: [],
    };
  },
  getTaskReport: async (): Promise<TaskReport> => {
    const tasks = await taskService.getAll();
    const count = (status: Task['status']) => tasks.filter((task) => task.status === status).length;
    const completed = count('completed');
    return {
      total: tasks.length,
      completed,
      pending: count('pending'),
      inProgress: count('in_progress'),
      overdue: tasks.filter((task) => task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'completed').length,
      completionRate: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
      avgCompletionTime: 0,
      statusBreakdown: ['pending', 'in_progress', 'review', 'completed'].map((status) => ({
        status,
        count: count(status as Task['status']),
      })),
    };
  },
};

export const settingsService = {
  getCompanySettings: async (): Promise<CompanySettings> => ({
    name: '',
    email: '',
    phone: '',
    website: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    pincode: '',
    gstNumber: '',
    panNumber: '',
    currency: 'INR',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    dateFormat: 'DD/MM/YYYY',
    ...unwrap(await api.get<ApiEnvelope<Partial<CompanySettings>>>('/settings/company')),
  }),
  updateCompanySettings: async (data: Partial<CompanySettings>) => unwrap(await api.put<ApiEnvelope<Partial<CompanySettings>>>('/settings/company', data)),
  linkEmployee:async(employeeId:string,userId:string)=>unwrap(await api.post<ApiEnvelope<any>>('/settings/employee-link',{employeeId,userId})),
  getRolePermissions: async () => unwrap(await api.get<ApiEnvelope<any>>('/settings/access')),
  updateRolePermissions: async (fields:object) => unwrap(await api.put<ApiEnvelope<any>>('/settings/access',fields)),
  getUsers: async (): Promise<User[]> => (await settingsService.getRolePermissions()).users.map((u:any)=>mapUser({...u,roles:[]})),
};
