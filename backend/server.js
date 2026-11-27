require('dotenv').config();

const cors = require('cors');
const express = require('express');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.get('/health', (_request, response) => {
  response.json({ status: 'ok', service: 'connectx-backend' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`ConnectX backend listening on port ${port}`);
});
