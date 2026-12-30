require('dotenv').config();
const express = require('express');
const { connectMongo, requireDatabase, health } = require('./database');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

// The API can still report health when Firebase credentials are missing.
const admin = require('firebase-admin');
const fs = require('node:fs');
const path = require('node:path');
if (!admin.apps.length) {
  try {
    const file = path.join(__dirname, 'firebase-admin-sdk.json');
    const json = process.env.FIREBASE_ADMIN_SDK_JSON ||
      (fs.existsSync(file) && fs.readFileSync(file, 'utf8'));
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
    if (json) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(json)) });
    else if (projectId) admin.initializeApp({ projectId });
  } catch {
    console.warn('Firebase Admin configuration is invalid.');
  }
}

const app = express();
if (process.env.VERCEL === '1') app.set('trust proxy', 1);

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*' }));
app.use('/api/symptoms', require('./routes/symptoms'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 500, standardHeaders: true, legacyHeaders: false }));

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/hospitals/admin', rateLimit({
  windowMs: 60_000, max: 12, skipSuccessfulRequests: true,
  standardHeaders: true, legacyHeaders: false,
}));
app.use('/api', requireDatabase);
app.get('/api/health', health);
app.use('/api/hospitals',      require('./routes/hospitals'));
app.use('/api/patient',        require('./routes/patientAuth'));
app.use('/api/hospital',       require('./routes/hospitalAuth'));
app.use('/api/blood-requests', require('./routes/bloodRequests'));
app.use('/api/appointments',   require('./routes/appointments'));
app.use('/api/reviews',        require('./routes/reviews'));

// Avoid returning or logging submitted JSON in parser errors.
app.use((error, _req, res, next) => {
  if (error.type === 'entity.too.large' || error.type === 'entity.parse.failed') {
    return res.status(error.status).json({ error: 'Invalid request body.' });
  }
  next(error);
});

module.exports = { app, connectMongo };
