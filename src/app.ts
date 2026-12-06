import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { csrfGuard } from './middleware/csrf.middleware.js';
import { errorHandler, notFound } from './middleware/error.middleware.js';
import { requestLog } from './middleware/request-log.middleware.js';
import routes from './routes.js';

// The Express app: settings, global middleware, routes and error handling, in the order they run.
// Starting the HTTP server is server.ts's job.

const FRONTEND_URLS = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);

const app = express();

app.disable('x-powered-by');
// The frontend (Next.js) forwards /api/* from the same machine; trust it for the client IP (rate limit).
app.set('trust proxy', 'loopback');

app.use(cors({ origin: FRONTEND_URLS, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', requestLog);
app.use('/api', csrfGuard(FRONTEND_URLS));

app.use(routes);

app.use('/api', notFound);
app.use(errorHandler);

export default app;
