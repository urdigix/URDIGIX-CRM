import prisma from '../config/database';
import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, AccessTokenPayload } from '../utils/token';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
    return;
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    res.status(401).json({ success: false, message: 'Authentication required. Invalid token format.' });
    return;
  }

  try {
    const decoded = verifyAccessToken(token);
    if (!decoded.session) return void res.status(401).json({success:false,message:'Sign in again.'});
    const user = await prisma.user.findFirst({
      where: {id:decoded.userId, deletedAt:null, isActive:true, refreshToken:decoded.session},
      select:{roles:{select:{role:{select:{name:true}}}}}
    });
    if (!user) return void res.status(401).json({success:false,message:'Session inactive.'});
    req.user = {...decoded, roles:user.roles.map(r => r.role.name)};
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired access token.' });
  }
};
