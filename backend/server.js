require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'connectx-backend',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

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
  await connectToDatabase();
  return app.listen(port, '0.0.0.0', () => {
    console.log(`ConnectX backend listening on port ${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, connectToDatabase, startServer };
