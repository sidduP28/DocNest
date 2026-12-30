require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const { app, connectMongo } = require('./app');

// Socket.io (only for local dev — not available on Vercel serverless)
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
});
app.set('io', io);

const socketHandlers = require('./socket/socketHandlers');
socketHandlers(io);

// Start HTTP immediately. Database routes wait for the shared connection.
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`DocNest backend running on http://localhost:${PORT}`));
connectMongo().catch(() => console.warn('MongoDB unavailable. API requests will retry.'));
