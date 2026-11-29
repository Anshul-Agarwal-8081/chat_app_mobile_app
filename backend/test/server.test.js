const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const mongoose = require('mongoose');
const { app } = require('../server');

let server;
let healthUrl;

before(async () => {
  await mongoose.disconnect();
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  healthUrl = `http://127.0.0.1:${server.address().port}/api/health`;
});

after(async () => { if (server?.listening) await new Promise((resolve) => server.close(resolve)); });

test('health endpoint reports unavailable when MongoDB is disconnected', async () => {
  const response = await fetch(healthUrl);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    status: 'error', service: 'connectx-backend', database: 'disconnected',
  });
});
