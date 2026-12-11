const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000').split(',').map(origin => origin.trim());
app.use(helmet());
app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error('CORS origin not allowed'));
} }));
app.use(express.json({ limit: '32kb' }));
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api', publicRoutes);
app.use('/api/admin', adminRoutes);
const clientBuild = path.resolve(__dirname, '../client/dist');
app.use(express.static(clientBuild));
app.get(/^(?!\/api).*/, (_req, res, next) => res.sendFile(path.join(clientBuild, 'index.html'), error => { if (error) next(); }));
app.use((req, res) => res.status(404).json({ message: `المسار غير موجود: ${req.method} ${req.path}` }));
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(400).json({ message: error.message });
  if (error.code === 11000) return res.status(409).json({ message: 'القيمة موجودة مسبقاً.' });
  res.status(error.message === 'CORS origin not allowed' ? 403 : 500).json({ message: error.message === 'CORS origin not allowed' ? error.message : 'حدث خطأ في الخادم.' });
});

module.exports = app;
