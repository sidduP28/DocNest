const mongoose = require('mongoose');

let pending;

async function connectMongo() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');

  // Share one attempt during a cold start. A later request can retry a failure.
  if (!pending) {
    pending = mongoose.connect(process.env.MONGODB_URI, {
      dbName: 'docnest',
      serverSelectionTimeoutMS: 5000,
    }).finally(() => { pending = undefined; });
  }
  await pending;
}

async function requireDatabase(_req, res, next) {
  try {
    await connectMongo();
  } catch {
    return res.status(503).set('Cache-Control', 'no-store').json({
      status: 'unavailable',
      message: 'Database unavailable. Please try again shortly.',
    });
  }
  next();
}

async function health(_req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 3000 });
    res.json({ status: 'ok', time: new Date() });
  } catch {
    res.status(503).json({ status: 'unavailable', time: new Date() });
  }
}

module.exports = { connectMongo, requireDatabase, health };
