/**
 * Sprint Hive — Backend Server
 * Entry point for the Express + Socket.io server
 */

if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}

const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const connectDB = require('./config/db');
const AppError = require('./utils/AppError');
// Register ALL Mongoose schemas before any route handlers run
require('./models/index');
const registerSocketHandlers = require('./socket');

// ──────────────────────────────────────────────
// App & HTTP Server Setup
// ──────────────────────────────────────────────
const app = express();
const server = http.createServer(app);

// Configure trust proxy only when running behind a reverse proxy (e.g. Render, Railway, Nginx)
if (process.env.TRUST_PROXY === 'true' || process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// ──────────────────────────────────────────────
// Strict CORS Allowlist
// ──────────────────────────────────────────────
const buildAllowedOrigins = () => {
  const configured = [
    process.env.CLIENT_URL,
    ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : []),
  ]
    .map((origin) => origin && origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return configured.length > 0 ? configured : ['http://localhost:5173'];
};

const corsOriginCheck = (origin, callback) => {
  // Allow same-origin / server-to-server / curl requests with no Origin header
  if (!origin) return callback(null, true);
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowed = buildAllowedOrigins();
  if (allowed.includes(normalized)) {
    return callback(null, true);
  }
  return callback(new AppError(`CORS policy: origin ${origin} is not allowed`, 403));
};

// ──────────────────────────────────────────────
// Socket.io Setup
// ──────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: corsOriginCheck,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

app.set('io', io);
registerSocketHandlers(io);

// ──────────────────────────────────────────────
// Security Middleware
// ──────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS must run BEFORE rate limiters so 429 responses still include CORS headers
app.use(
  cors({
    origin: corsOriginCheck,
    credentials: true, // required for httpOnly cookie exchange
  })
);

// Global API rate limiter
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api', globalLimiter);

// Stricter auth rate limiter (applied in auth routes for login/register/forgot-pw)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many auth attempts. Please try again later.' },
});
app.set('authLimiter', authLimiter);

// ──────────────────────────────────────────────
// General Middleware
// ──────────────────────────────────────────────
app.use(cookieParser()); // must come before routes that read cookies
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Prevent search engines from indexing API or uploaded file endpoints
app.use(['/api', '/uploads'], (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// Serve ONLY public user avatars from /uploads; private task attachments must go
// through the authenticated /api/tasks/:taskId/files/:fileId/download endpoint.
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
app.get('/uploads/:filename', (req, res, next) => {
  const safeName = path.basename(req.params.filename || '');
  if (!safeName.startsWith('avatar-')) {
    return next(new AppError('Direct access to private attachments is forbidden.', 403));
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return next(new AppError('File not found', 404));
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(resolved);
});

// ──────────────────────────────────────────────
// Routes
// ──────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: '⚡ Sprint Hive API is running',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Auth routes
app.use('/api/auth', require('./routes/auth.routes'));

// Organization routes
app.use('/api/organizations', require('./routes/organization.routes'));

// Feature routes
app.use('/api/projects', require('./routes/project.routes'));
app.use('/api/projects/:projectId/tasks', require('./routes/task.routes'));
app.use('/api/projects/:projectId/bugs', require('./routes/bug.routes'));
app.use('/api/tasks/:taskId/comments', require('./routes/comment.routes'));
app.use('/api/tasks/:taskId/files', require('./routes/file.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/analytics', require('./routes/analytics.routes'));
app.use('/api/search', require('./routes/search.routes'));
app.use('/api/activities', require('./routes/activity.routes'));
app.use('/api/my-tasks', require('./routes/myTask.routes'));

// ──────────────────────────────────────────────
// Cron Jobs
// ──────────────────────────────────────────────
const cron = require('node-cron');
const { Task } = require('./models/Task.model');
const { createAndEmitNotification } = require('./services/notification.service');

if (process.env.NODE_ENV !== 'test') {
  cron.schedule('0 8 * * *', async () => {
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const startOfTomorrow = new Date(tomorrow.setHours(0, 0, 0, 0));
      const endOfTomorrow = new Date(tomorrow.setHours(23, 59, 59, 999));

      const tasks = await Task.find({
        deadline: { $gte: startOfTomorrow, $lte: endOfTomorrow },
        status: { $ne: 'completed' },
        isArchived: false,
        assignedTo: { $exists: true, $ne: null },
      });

      for (const task of tasks) {
        try {
          await createAndEmitNotification(app.get('io'), {
            recipient: task.assignedTo,
            actor: task.createdBy || null,
            type: 'deadline_approaching',
            message: `Reminder: Task "${task.title}" is due tomorrow!`,
            link: `/app/projects/${task.project}`,
            meta: { project: task.project, task: task._id },
          });
        } catch (itemErr) {
          console.error(`Cron reminder failed for task ${task._id}:`, itemErr.message);
        }
      }
    } catch (err) {
      console.error('Cron job error:', err);
    }
  });
}

// ──────────────────────────────────────────────
// 404 Handler
// ──────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ──────────────────────────────────────────────
// Global Error Handler
// ──────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      statusCode = 413;
      message = 'File is too large. Maximum allowed size is 10 MB.';
    } else {
      statusCode = 400;
    }
  }

  // Only log unexpected server errors (status >= 500). Expected auth failures
  // such as missing/invalid/expired refresh tokens (401) are considered normal
  // control flow and should not produce noisy error logs or stack traces.
  if (statusCode >= 500) {
    if (process.env.NODE_ENV === 'development') {
      console.error('🔥 Error:', err);
    } else {
      // In production, log minimal server error info to avoid leaking sensitive details
      console.error(`🔥 Server error: ${message}`);
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err.errorCode && { errorCode: err.errorCode }),
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500 && { stack: err.stack }),
  });
});

// ──────────────────────────────────────────────
// Start Server
// ──────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  server.listen(PORT, () => {
    console.log(`\n⚡ Sprint Hive API Server`);
    console.log(`🚀 Running on: http://localhost:${PORT}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV}`);
    console.log(`📡 Socket.io: active`);
    console.log(`🔗 Health check: http://localhost:${PORT}/api/health\n`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = { app, server, startServer };
