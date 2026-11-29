const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const express = require('express');
const { createUserRouter } = require('../routes/userRoutes');
const { createConversationRouter } = require('../routes/conversationRoutes');

const userAId = '64b000000000000000000001';
const userBId = '64b000000000000000000002';
const users = [
  { _id: userAId, name: 'Alex Student', email: 'alex@college.edu', passwordHash: 'private-hash', avatarUrl: '', bio: '', save: async function save() {} },
  { _id: userBId, name: 'Bailey Student', email: 'bailey@college.edu', passwordHash: 'private-hash', avatarUrl: '', bio: '', save: async function save() {} },
];
const conversations = [];
let nextConversationId = 1;
let server;
let baseUrl;

function query(value) {
  return {
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    populate() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

class InMemoryUser {
  static findById(id) { return query(users.find((user) => String(user._id) === String(id)) || null); }
  static find(filter) {
    const regexes = filter.$or.map((condition) => new RegExp(condition.name?.$regex || condition.email?.$regex, 'i'));
    const found = users.filter((user) => String(user._id) !== String(filter._id.$ne)
      && regexes.some((regex) => regex.test(user.name) || regex.test(user.email)));
    return query(found);
  }
}

class InMemoryConversation {
  static findOne(filter) {
    let found;
    if (filter.privateKey) found = conversations.find((item) => item.privateKey === filter.privateKey);
    else found = conversations.find((item) => item.type === filter.type
      && filter.participants.$all.every((id) => item.participants.includes(String(id)))
      && item.participants.length === filter.participants.$size);
    return query(found || null);
  }
  static async create(fields) {
    if (conversations.some((item) => item.privateKey === fields.privateKey)) {
      const error = new Error('duplicate private conversation'); error.code = 11000; throw error;
    }
    const item = { _id: `conversation-${nextConversationId++}`, updatedAt: new Date(), ...fields };
    conversations.push(item);
    return item;
  }
  static findById(id) { return query(conversations.find((item) => String(item._id) === String(id)) || null); }
  static find(filter) {
    return query(conversations.filter((item) => item.participants.includes(String(filter.participants))));
  }
}

class InMemoryMessage {
  static findOne() { return query(null); }
}

before(async () => {
  const app = express();
  app.use(express.json());
  const testAuth = (request, response, next) => {
    const userId = request.get('x-test-user');
    if (!users.some((user) => user._id === userId)) return response.status(401).json({ error: 'Authentication required.' });
    request.auth = { userId };
    return next();
  };
  app.use('/api/users', createUserRouter({ UserModel: InMemoryUser, authMiddleware: testAuth }));
  app.use('/api/conversations', createConversationRouter({
    UserModel: InMemoryUser,
    ConversationModel: InMemoryConversation,
    MessageModel: InMemoryMessage,
    authMiddleware: testAuth,
  }));
  app.use((error, _request, response, _next) => response.status(500).json({ error: error.message }));
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => { if (server?.listening) await new Promise((resolve) => server.close(resolve)); });

test('two users can find each other, edit profile, and get one shared private conversation', async () => {
  const missingAuth = await fetch(`${baseUrl}/users/search?q=ba`);
  assert.equal(missingAuth.status, 401);

  const search = await fetch(`${baseUrl}/users/search?q=ba`, { headers: { 'x-test-user': userAId } });
  const searchBody = await search.json();
  assert.equal(search.status, 200);
  assert.equal(searchBody.users.length, 1);
  assert.equal(searchBody.users[0].email, 'bailey@college.edu');
  assert.equal('passwordHash' in searchBody.users[0], false);

  const update = await fetch(`${baseUrl}/users/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-test-user': userAId },
    body: JSON.stringify({ username: 'Alex A.', bio: 'Campus photographer', avatarUrl: 'https://images.example.test/alex.jpg' }),
  });
  const updated = await update.json();
  assert.equal(update.status, 200);
  assert.equal(updated.user.name, 'Alex A.');
  assert.equal(updated.user.bio, 'Campus photographer');
  assert.equal('passwordHash' in updated.user, false);

  const start = (userId, targetId) => fetch(`${baseUrl}/conversations/private`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-test-user': userId },
    body: JSON.stringify({ userId: targetId }),
  });
  const first = await start(userAId, userBId);
  const firstBody = await first.json();
  const second = await start(userBId, userAId);
  const secondBody = await second.json();
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(firstBody.conversation.id, secondBody.conversation.id);
  assert.equal(conversations.length, 1);
  assert.equal(firstBody.conversation.participants.length, 2);
  assert.ok(firstBody.conversation.participants.every((person) => !('passwordHash' in person)));

  const chatsA = await fetch(`${baseUrl}/conversations`, { headers: { 'x-test-user': userAId } });
  const chatsB = await fetch(`${baseUrl}/conversations`, { headers: { 'x-test-user': userBId } });
  assert.equal((await chatsA.json()).conversations.length, 1);
  assert.equal((await chatsB.json()).conversations.length, 1);
});
