import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';

export interface AppError extends Error {
  statusCode?: number;
  errors?: any;
}

export const errorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if ('code' in err && err.code==='LIMIT_FILE_SIZE')return void res.status(413).json({success:false,message:'File too large.'});
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code==='P2034')
    return void res.status(409).json({success:false,message:'Concurrent update. Refresh and try again.'});
  const statusCode = err.statusCode ?? 500;
  let message = err.message ?? 'Internal Server Error';
  let errors = err.errors ?? null;

  // Handle Prisma unique constraint violations
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        message: 'Unique constraint violation. A record with this value already exists.',

      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        message: 'Record not found.',
      });
      return;
    }
  }

  if (statusCode >= 500) {
    console.error('CRM request failure', req.method, req.route?.path, err.name);
    message = 'Internal server error';
    errors = null;
  }
  res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
