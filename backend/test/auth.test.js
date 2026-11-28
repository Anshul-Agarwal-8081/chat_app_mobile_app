const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const { after, before, test } = require('node:test');
const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createAuthRouter } = require('../routes/authRoutes');
const { createGoogleAuthRouter } = require('../routes/googleAuthRoutes');

const testSecret = randomBytes(32).toString('hex');
const records = [];
const googleUsers = [];
const googleCodes = [];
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

class InMemoryGoogleUser {
  constructor(fields) {
    this._id = `google-${nextId++}`;
    this.avatarUrl = '';
    Object.assign(this, fields);
  }

  static async findOne(filter) {
    return googleUsers.find((user) => Object.entries(filter).every(([key, value]) => user[key] === value)) || null;
  }

  static async create(fields) {
    const user = new InMemoryGoogleUser(fields);
    googleUsers.push(user);
    return user;
  }

  static async findById(id) {
    return googleUsers.find((user) => user._id === id) || null;
  }

  async save() {}
}

class InMemoryGoogleCode {
  static async create(fields) {
    const record = { _id: `code-${nextId++}`, ...fields };
    googleCodes.push(record);
    return record;
  }

  static async findOne({ codeHash }) {
    return googleCodes.find((record) => record.codeHash === codeHash && record.expiresAt > new Date()) || null;
  }

  static async findOneAndDelete({ _id }) {
    const index = googleCodes.findIndex((record) => record._id === _id && record.expiresAt > new Date());
    return index === -1 ? null : googleCodes.splice(index, 1)[0];
  }
}

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter({ UserModel: InMemoryUser, secretProvider: () => testSecret }));
  app.use('/api/auth/google', createGoogleAuthRouter({
    UserModel: InMemoryGoogleUser,
    CodeModel: InMemoryGoogleCode,
    secretProvider: () => testSecret,
    configProvider: () => ({ clientId: 'test-client-id', clientSecret: 'test-client-secret', redirectUri: 'https://api.example.test/api/auth/google/callback' }),
    googleClientFactory: () => ({
      generateAuthUrl: ({ state }) => `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}`,
      getToken: async () => ({ tokens: { id_token: 'mock-google-id-token' } }),
      verifyIdToken: async ({ idToken, audience }) => {
        assert.equal(idToken, 'mock-google-id-token');
        assert.equal(audience, 'test-client-id');
        return { getPayload: () => ({
        sub: 'google-subject-123',
        email: 'google.student@college.edu',
        email_verified: true,
        name: 'Google Student',
        picture: 'https://example.test/avatar.png',
        }) };
      },
    }),
  }));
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

test('Google browser callback verifies identity and exchanges a one-time app code', async () => {
  const state = randomBytes(32).toString('hex');
  const codeVerifier = randomBytes(32).toString('hex');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const redirectUri = 'exp://192.168.1.10:8081/--/connectx-google';

  const start = await fetch(`${baseUrl}/google/start?${new URLSearchParams({
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
  })}`);
  const startBody = await start.json();
  assert.equal(start.status, 200);
  const googleState = new URL(startBody.authorizationUrl).searchParams.get('state');
  assert.ok(googleState);

  const callback = await fetch(`${baseUrl}/google/callback?${new URLSearchParams({ code: 'mock-google-code', state: googleState })}`, { redirect: 'manual' });
  assert.equal(callback.status, 302);
  const appRedirect = new URL(callback.headers.get('location'));
  assert.equal(`${appRedirect.protocol}//${appRedirect.host}${appRedirect.pathname}`, redirectUri);
  assert.equal(appRedirect.searchParams.get('state'), state);
  const code = appRedirect.searchParams.get('code');
  assert.ok(code);

  const wrongVerifier = await fetch(`${baseUrl}/google/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, codeVerifier: randomBytes(32).toString('hex'), state }),
  });
  assert.equal(wrongVerifier.status, 401);

  const exchange = await fetch(`${baseUrl}/google/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, codeVerifier, state }),
  });
  const session = await exchange.json();
  assert.equal(exchange.status, 200);
  assert.equal(session.user.email, 'google.student@college.edu');
  assert.equal(session.user.name, 'Google Student');
  assert.equal('passwordHash' in session.user, false);
  assert.equal(jwt.verify(session.token, testSecret).sub, session.user.id);
  assert.equal(googleUsers.length, 1);

  const replay = await fetch(`${baseUrl}/google/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, codeVerifier, state }),
  });
  assert.equal(replay.status, 401);

  const cancelledState = randomBytes(32).toString('hex');
  const cancelledStart = await fetch(`${baseUrl}/google/start?${new URLSearchParams({
    redirect_uri: redirectUri,
    state: cancelledState,
    code_challenge: codeChallenge,
  })}`);
  const cancelledAuthorization = await cancelledStart.json();
  const signedCancelledState = new URL(cancelledAuthorization.authorizationUrl).searchParams.get('state');
  const cancelledCallback = await fetch(`${baseUrl}/google/callback?${new URLSearchParams({ error: 'access_denied', state: signedCancelledState })}`, { redirect: 'manual' });
  assert.equal(new URL(cancelledCallback.headers.get('location')).searchParams.get('error'), 'cancelled');

  const secondState = randomBytes(32).toString('hex');
  const secondVerifier = randomBytes(32).toString('hex');
  const secondChallenge = createHash('sha256').update(secondVerifier).digest('base64url');
  const secondStart = await fetch(`${baseUrl}/google/start?${new URLSearchParams({
    redirect_uri: redirectUri,
    state: secondState,
    code_challenge: secondChallenge,
  })}`);
  const secondAuthorization = await secondStart.json();
  const secondGoogleState = new URL(secondAuthorization.authorizationUrl).searchParams.get('state');
  const secondCallback = await fetch(`${baseUrl}/google/callback?${new URLSearchParams({ code: 'another-google-code', state: secondGoogleState })}`, { redirect: 'manual' });
  const secondAppRedirect = new URL(secondCallback.headers.get('location'));
  const secondExchange = await fetch(`${baseUrl}/google/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: secondAppRedirect.searchParams.get('code'), codeVerifier: secondVerifier, state: secondState }),
  });
  assert.equal(secondExchange.status, 200);
  assert.equal(googleUsers.length, 1);
});
