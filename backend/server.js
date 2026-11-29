require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

const cors = require('cors');
const express = require('express');
const http = require('node:http');
const mongoose = require('mongoose');
const { Server: SocketServer } = require('socket.io');
const { authRoutes } = require('./routes/authRoutes');
const { googleAuthRoutes } = require('./routes/googleAuthRoutes');
const { userRoutes } = require('./routes/userRoutes');
const { conversationRoutes } = require('./routes/conversationRoutes');
const { createUploadRouter } = require('./routes/uploadRoutes');
const { createSocketHandlers } = require('./socket');

const app = express();
const port = Number(process.env.PORT) || 3000;
const httpServer = http.createServer(app);
const io = new SocketServer(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});
app.set('io', io);
app.set('socketHandlers', createSocketHandlers(io));

app.use(cors());
app.use(express.json());

app.get('/api/health', (_request, response) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  response.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? 'ok' : 'error',
    service: 'connectx-backend',
    database: databaseConnected ? 'connected' : 'disconnected',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/auth/google', googleAuthRoutes);
app.use('/api/users', userRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/uploads', createUploadRouter());

app.use((_request, response) => {
  response.status(404).json({ error: 'Route not found' });
});

app.use((error, _request, response, _next) => {
  const statusCode = Number(error.status) >= 400 && Number(error.status) < 600 ? Number(error.status) : 500;
  if (statusCode >= 500) console.error(`Request error (${error.name || 'Error'}).`);
  response.status(statusCode).json({ error: statusCode >= 500 ? 'Internal server error' : error.message });
});

async function connectToDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('MONGODB_URI is not set; starting without a database connection.');
    return false;
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log('Connected to MongoDB.');
    return true;
  } catch (error) {
    console.error(`MongoDB connection failed (${error.name || 'Error'}). Check MONGODB_URI and Atlas network access.`);
    return false;
  }
}

async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.warn('JWT_SECRET is missing or too short; authentication requests will fail until it is configured.');
  }
  await connectToDatabase();
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`ConnectX backend listening on port ${port}`);
  });
  return httpServer;
}

if (require.main === module) {
  startServer();
}

module.exports = { app, connectToDatabase, startServer, httpServer, io };
