const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const express = require('express');
const { createUploadRouter } = require('../routes/uploadRoutes');

const conversationId = '64c000000000000000000001';
const userA = '64b000000000000000000001';
const userB = '64b000000000000000000002';
const outsider = '64b000000000000000000003';
let server;
let baseUrl;
let uploadNumber = 0;
const uploadedResources = [];

const ConversationModel = {
  async findById(id) { return String(id) === conversationId ? { participants: [userA, userB] } : null; },
};
const uploader = {
  upload_stream(options, callback) {
    uploadedResources.push(options.resource_type);
    return { end() { callback(null, { secure_url: `https://res.cloudinary.com/demo/${options.resource_type}/upload/connectx/file-${++uploadNumber}`, public_id: `connectx/file-${uploadNumber}`, format: options.resource_type === 'image' ? 'jpg' : 'pdf' }); } };
  },
};

before(async () => {
  const app = express();
  app.use('/api/uploads', createUploadRouter({
    ConversationModel, uploader,
    env: { CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'test-secret' },
    authMiddleware(request, response, next) {
      request.auth = { userId: request.get('x-test-user') };
      return next();
    },
  }));
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/uploads`;
});

after(async () => { if (server?.listening) await new Promise((resolve) => server.close(resolve)); });

async function upload(userId, filename, mimeType, bytes = 'test-file') {
  const form = new FormData();
  form.append('conversationId', conversationId);
  form.append('file', new Blob([bytes], { type: mimeType }), filename);
  const response = await fetch(baseUrl, { method: 'POST', headers: { 'x-test-user': userId }, body: form });
  return { status: response.status, body: await response.json() };
}

test('conversation participants can upload images and documents while invalid or oversized files are rejected', async () => {
  const image = await upload(userA, 'campus.jpg', 'image/jpeg');
  const document = await upload(userB, 'notes.pdf', 'application/pdf');
  assert.equal(image.status, 201);
  assert.equal(image.body.media.kind, 'image');
  assert.equal(image.body.media.url.startsWith('https://res.cloudinary.com/'), true);
  assert.equal(document.status, 201);
  assert.equal(document.body.media.kind, 'document');
  assert.deepEqual(uploadedResources, ['image', 'raw']);

  assert.equal((await upload(outsider, 'blocked.pdf', 'application/pdf')).status, 404);
  assert.equal((await upload(userA, 'program.exe', 'application/octet-stream')).status, 400);
  assert.equal((await upload(userA, 'huge.pdf', 'application/pdf', Buffer.alloc(10 * 1024 * 1024 + 1))).status, 413);
});
