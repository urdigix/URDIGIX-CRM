import express from 'express';
import path from 'node:path';
import prisma from './config/database';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { errorHandler } from './middleware/errorHandler';
import apiRouter from './routes/api';

const app = express();
const webRoot = process.env.WEB_ROOT;
if (webRoot) app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet({
  crossOriginResourcePolicy: false,
}) as any);

// Enable CORS
app.use(cors({
  origin: process.env.CORS_ORIGIN || (webRoot ? false : 'http://localhost:5173'),
}) as any);

// Compression for responses
app.use(compression() as any);

// Logger
app.use(morgan((process.env.NODE_ENV === 'development' ? 'dev' : 'combined') as any) as any);

// Body Parsers
app.set('json replacer', (_key: string, value: unknown) => typeof value === 'bigint' ? value.toString() : value);
app.use(express.json({ limit: '10mb' }) as any);
app.use(express.urlencoded({ extended: true, limit: '10mb' }) as any);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per window
  message: { success: false, message: 'Too many requests from this IP, please try again later.' },
});
app.use('/api', limiter as any);

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true });
  } catch {
    res.status(503).json({ success: false });
  }
});

// API Routes
app.use('/api', apiRouter as any);

app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'API route not found.' });
});

if (webRoot) {
  app.use(express.static(webRoot));
  app.get('*', (_req, res) => res.sendFile(path.join(webRoot, 'index.html')));
}

// Global Error Handler
app.use(errorHandler as any);

export default app;
