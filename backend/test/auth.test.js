const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { after, before, test } = require('node:test');
const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createAuthRouter } = require('../routes/authRoutes');

const testSecret = randomBytes(32).toString('hex');
const records = [];
let nextId = 1;
let server;
let baseUrl;

class InMemoryUser {
  static findOne({ email }) {
    const user = records.find((record) => record.email === email) || null;
    return { select: async () => user };
  }

  static async create(fields) {
    if (records.some((record) => record.email === fields.email)) {
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }
    const user = { _id: String(nextId++), avatarUrl: '', ...fields };
    records.push(user);
    return user;
  }

  static async findById(id) {
    return records.find((record) => record._id === id) || null;
  }
}

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter({ UserModel: InMemoryUser, secretProvider: () => testSecret }));
  app.use((_request, response) => response.status(404).json({ error: 'Route not found' }));
  app.use((error, _request, response, _next) => response.status(500).json({ error: 'Internal server error' }));

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
});

test('signup, duplicate email, login, invalid credentials, and protected profile', async () => {
  const signupResponse = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Student', email: ' STUDENT@COLLEGE.EDU ', password: 'college-pass-123' }),
  });
  const signup = await signupResponse.json();
  assert.equal(signupResponse.status, 201);
  assert.equal(signup.user.email, 'student@college.edu');
  assert.equal(signup.user.name, 'Test Student');
  assert.equal('passwordHash' in signup.user, false);
  assert.equal(jwt.verify(signup.token, testSecret).sub, signup.user.id);
  assert.notEqual(records[0].passwordHash, 'college-pass-123');
  assert.equal(await bcrypt.compare('college-pass-123', records[0].passwordHash), true);

  const duplicateResponse = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Another Student', email: 'student@college.edu', password: 'college-pass-123' }),
  });
  assert.equal(duplicateResponse.status, 409);

  const badPasswordResponse = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@college.edu', password: 'wrong-password' }),
  });
  assert.equal(badPasswordResponse.status, 401);

  const loginResponse = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'STUDENT@COLLEGE.EDU', password: 'college-pass-123' }),
  });
  const login = await loginResponse.json();
  assert.equal(loginResponse.status, 200);
  assert.ok(login.token);

  const unauthorized = await fetch(`${baseUrl}/me`);
  assert.equal(unauthorized.status, 401);

  const profileResponse = await fetch(`${baseUrl}/me`, {
    headers: { Authorization: `Bearer ${login.token}` },
  });
  const profile = await profileResponse.json();
  assert.equal(profileResponse.status, 200);
  assert.deepEqual(profile.user, signup.user);
});

test('registration rejects invalid input', async () => {
  const response = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Student', email: 'not-an-email', password: 'short' }),
  });
  assert.equal(response.status, 400);
});
