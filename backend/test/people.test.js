const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const express = require('express');
const { createUserRouter } = require('../routes/userRoutes');
const { createConversationRouter } = require('../routes/conversationRoutes');

const userAId = '64b000000000000000000001';
const userBId = '64b000000000000000000002';
const userCId = '64b000000000000000000003';
const users = [
  { _id: userAId, name: 'Alex Student', email: 'alex@college.edu', passwordHash: 'private-hash', avatarUrl: '', bio: '', blockedUsers: [], pushTokens: [], save: async function save() {} },
  { _id: userBId, name: 'Bailey Student', email: 'bailey@college.edu', passwordHash: 'private-hash', avatarUrl: '', bio: '', blockedUsers: [], pushTokens: [], save: async function save() {} },
  { _id: userCId, name: 'Casey Student', email: 'casey@college.edu', passwordHash: 'private-hash', avatarUrl: '', bio: '', blockedUsers: [], pushTokens: [], save: async function save() {} },
];
const conversations = [];
const messages = [];
let nextConversationId = 1;
let nextMessageId = 1;
let server;
let baseUrl;

function query(value) {
  let result = value;
  return {
    select() { return this; },
    sort(specification) {
      if (Array.isArray(result) && specification) {
        const [[key, direction]] = Object.entries(specification);
        result = [...result].sort((left, right) => (new Date(left[key]) - new Date(right[key])) * direction);
      }
      return this;
    },
    limit(size) { if (Array.isArray(result)) result = result.slice(0, size); return this; },
    populate() { return this; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
}

class InMemoryUser {
  static findById(id) { return query(users.find((user) => String(user._id) === String(id)) || null); }
  static find(filter) {
    if (filter._id?.$in) return query(users.filter((user) => filter._id.$in.some((id) => String(id) === String(user._id))));
    if (!filter.$or) return query([]);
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
    const item = { _id: `64b0000000000000000000${String(nextConversationId++).padStart(2, '0')}`, updatedAt: new Date(), ...fields, save: async function save() {} };
    conversations.push(item);
    return item;
  }
  static findById(id) { return query(conversations.find((item) => String(item._id) === String(id)) || null); }
  static find(filter) {
    return query(conversations.filter((item) => item.participants.includes(String(filter.participants))));
  }
}

class InMemoryMessage {
  static async create(fields) {
    const message = {
      _id: `64c0000000000000000000${String(nextMessageId++).padStart(2, '0')}`,
      createdAt: new Date(Date.now() + nextMessageId),
      ...fields,
    };
    messages.push(message);
    return message;
  }
  static find(filter) {
    let found = messages.filter((message) => String(message.conversation) === String(filter.conversation)
      && (!filter.sender?.$ne || String(message.sender) !== String(filter.sender.$ne))
      && (!filter.readBy || filter.readBy.$ne === undefined || !(message.readBy || []).some((id) => String(id) === String(filter.readBy.$ne)))
      && (!filter._id?.$in || filter._id.$in.includes(message._id)));
    if (filter.$or) {
      found = found.filter((message) => filter.$or.some((condition) => {
        if (condition.createdAt?.$lt) return message.createdAt < condition.createdAt.$lt;
        return message.createdAt.getTime() === condition.createdAt.getTime() && message._id < condition._id.$lt;
      }));
    }
    return query(found.sort((a, b) => b.createdAt - a.createdAt || b._id.localeCompare(a._id)));
  }
  static findOne(filter) {
    const message = messages.filter((item) => String(item.conversation) === String(filter.conversation)
      && (!filter._id || item._id === String(filter._id)))
      .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
    return query(message);
  }
  static countDocuments(filter) {
    return Promise.resolve(messages.filter((message) => String(message.conversation) === String(filter.conversation)
      && (!filter.sender?.$ne || String(message.sender) !== String(filter.sender.$ne))
      && (!filter.readBy?.$ne || !(message.readBy || []).some((id) => String(id) === String(filter.readBy.$ne)))).length);
  }
  static async updateMany(filter, update) {
    messages.filter((message) => String(message.conversation) === String(filter.conversation)
      && (!filter.sender?.$ne || String(message.sender) !== String(filter.sender.$ne))
      && (!filter.readBy?.$ne || !(message.readBy || []).some((id) => String(id) === String(filter.readBy.$ne))))
      .forEach((message) => Object.entries(update.$addToSet || {}).forEach(([key, value]) => {
        message[key] ||= [];
        if (!message[key].some((id) => String(id) === String(value))) message[key].push(value);
      }));
  }
  static async deleteOne(filter) {
    const index = messages.findIndex((message) => message._id === String(filter._id)
      && String(message.conversation) === String(filter.conversation)
      && String(message.sender) === String(filter.sender));
    if (index < 0) return { deletedCount: 0 };
    messages.splice(index, 1);
    return { deletedCount: 1 };
  }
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
  app.use('/api/users', createUserRouter({ UserModel: InMemoryUser, ConversationModel: InMemoryConversation, authMiddleware: testAuth }));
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

test('two users can find each other, edit profile, get one private conversation, and exchange paginated messages', async () => {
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

  const conversationId = firstBody.conversation.id;
  const send = (userId, text) => fetch(`${baseUrl}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-test-user': userId },
    body: JSON.stringify({ text }),
  });
  const firstMessage = await send(userAId, '  Hello Bailey  ');
  const firstMessageBody = await firstMessage.json();
  assert.equal(firstMessage.status, 201);
  assert.equal(firstMessageBody.message.text, 'Hello Bailey');
  assert.equal(firstMessageBody.message.senderId, userAId);
  assert.equal(firstMessageBody.message.recipientId, userBId);
  assert.ok(firstMessageBody.message.createdAt);
  assert.equal((await send(userBId, 'Hi Alex!')).status, 201);
  assert.equal((await send(userAId, '   ')).status, 400);

  const latestPage = await fetch(`${baseUrl}/conversations/${conversationId}/messages?limit=1`, { headers: { 'x-test-user': userBId } });
  const latestBody = await latestPage.json();
  assert.equal(latestBody.messages.length, 1);
  assert.equal(latestBody.messages[0].text, 'Hi Alex!');
  assert.equal(latestBody.hasMore, true);
  const earlierPage = await fetch(`${baseUrl}/conversations/${conversationId}/messages?limit=1&cursor=${encodeURIComponent(latestBody.nextCursor)}`, { headers: { 'x-test-user': userBId } });
  const earlierBody = await earlierPage.json();
  assert.equal(earlierBody.messages[0].text, 'Hello Bailey');
  assert.equal(earlierBody.hasMore, false);

  const reply = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-user': userAId },
    body: JSON.stringify({ text: 'Replying here', replyToId: latestBody.messages[0].id }),
  });
  const replyBody = await reply.json();
  assert.equal(reply.status, 201);
  assert.equal(replyBody.message.replyToId, latestBody.messages[0].id);

  const markedRead = await fetch(`${baseUrl}/conversations/${conversationId}/read`, { method: 'POST', headers: { 'x-test-user': userAId } });
  assert.equal(markedRead.status, 200);
  assert.equal((await markedRead.json()).markedRead, 1);
  const refreshedChats = await fetch(`${baseUrl}/conversations`, { headers: { 'x-test-user': userAId } });
  assert.equal((await refreshedChats.json()).conversations[0].unreadCount, 0);

  const shareMedia = (userId, media) => fetch(`${baseUrl}/conversations/${conversationId}/messages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-test-user': userId },
    body: JSON.stringify({ text: '', media }),
  });
  const image = { kind: 'image', url: 'https://res.cloudinary.com/demo/image/upload/connectx/campus.jpg', publicId: 'connectx/campus', filename: 'campus.jpg', mimeType: 'image/jpeg', size: 1200, format: 'jpg' };
  const document = { kind: 'document', url: 'https://res.cloudinary.com/demo/raw/upload/connectx/notes.pdf', publicId: 'connectx/notes', filename: 'notes.pdf', mimeType: 'application/pdf', size: 900, format: 'pdf' };
  assert.equal((await shareMedia(userAId, image)).status, 201);
  assert.equal((await shareMedia(userBId, document)).status, 201);
  const receivedMedia = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, { headers: { 'x-test-user': userAId } });
  const attachments = (await receivedMedia.json()).messages.filter((message) => message.media).map((message) => message.media.kind);
  assert.deepEqual(attachments, ['image', 'document']);
  const invalidMedia = await shareMedia(userAId, { ...image, url: 'https://example.com/file.jpg' });
  assert.equal(invalidMedia.status, 400);

  const forbiddenHistory = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, { headers: { 'x-test-user': userCId } });
  assert.equal(forbiddenHistory.status, 404);
  const forbiddenDelete = await fetch(`${baseUrl}/conversations/${conversationId}/messages/${firstMessageBody.message.id}`, {
    method: 'DELETE', headers: { 'x-test-user': userBId },
  });
  assert.equal(forbiddenDelete.status, 403);
  const senderDelete = await fetch(`${baseUrl}/conversations/${conversationId}/messages/${firstMessageBody.message.id}`, {
    method: 'DELETE', headers: { 'x-test-user': userAId },
  });
  assert.equal(senderDelete.status, 200);
  const afterDelete = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, { headers: { 'x-test-user': userAId } });
  assert.deepEqual((await afterDelete.json()).messages.map((message) => message.text), ['Hi Alex!', 'Replying here', '', '']);
});

test('three users create a group with admin-only controls and removed members lose access', async () => {
  const request = (method, path, userId, body) => fetch(`${baseUrl}${path}`, {
    method, headers: { 'Content-Type': 'application/json', 'x-test-user': userId },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const created = await request('POST', '/conversations/groups', userAId, { title: 'Campus project', memberIds: [userBId, userCId, userCId] });
  const body = await created.json();
  assert.equal(created.status, 201, JSON.stringify(body));
  assert.equal(body.group.participants.length, 3);
  assert.deepEqual(body.group.admins, [userAId]);
  const groupId = body.group.id;

  assert.equal((await request('PATCH', '/conversations/groups/not-a-valid-id', userAId, { title: 'Invalid' })).status, 400);
  assert.equal((await request('POST', '/conversations/groups/not-a-valid-id/members', userAId, { userId: userCId })).status, 400);
  assert.equal((await request('DELETE', `/conversations/groups/not-a-valid-id/members/${userCId}`, userAId)).status, 400);
  assert.equal((await request('PATCH', `/conversations/groups/${groupId}`, userBId, { title: 'Unauthorized rename' })).status, 403);
  assert.equal((await request('POST', `/conversations/groups/${groupId}/members`, userBId, { userId: userAId })).status, 403);
  assert.equal((await request('DELETE', `/conversations/groups/${groupId}/members/${userCId}`, userBId)).status, 403);
  assert.equal((await request('POST', `/conversations/groups/${groupId}/members`, userAId, { userId: userBId })).status, 409);
  assert.equal((await request('PATCH', `/conversations/groups/${groupId}`, userAId, { title: 'Project team' })).status, 200);
  assert.equal((await request('POST', `/conversations/${groupId}/messages`, userAId, { text: 'Group hello' })).status, 201);
  const memberHistory = await request('GET', `/conversations/${groupId}/messages`, userBId);
  assert.equal((await memberHistory.json()).messages[0].text, 'Group hello');
  assert.equal((await request('DELETE', `/conversations/groups/${groupId}/members/${userCId}`, userAId)).status, 200);
  assert.equal((await request('GET', `/conversations/${groupId}/messages`, userCId)).status, 404);
  assert.equal((await request('POST', `/conversations/${groupId}/messages`, userCId, { text: 'I was removed' })).status, 404);
  assert.equal((await request('POST', `/conversations/groups/${groupId}/members`, userAId, { userId: userCId })).status, 200);
});

test('blocking prevents new private interactions and can be reversed', async () => {
  const request = (method, path, userId, body) => fetch(`${baseUrl}${path}`, {
    method, headers: { 'Content-Type': 'application/json', 'x-test-user': userId },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.equal((await request('POST', `/users/${userBId}/block`, userAId)).status, 200);
  const blocked = await request('GET', '/users/blocked', userAId);
  assert.deepEqual((await blocked.json()).users.map((user) => user.id), [userBId]);
  assert.equal((await request('POST', '/conversations/private', userAId, { userId: userBId })).status, 403);
  const privateId = conversations.find((item) => item.type === 'private')?._id;
  if (privateId) assert.equal((await request('POST', `/conversations/${privateId}/messages`, userBId, { text: 'Blocked' })).status, 403);
  assert.equal((await request('DELETE', `/users/${userBId}/block`, userAId)).status, 200);
  assert.equal((await request('POST', '/conversations/private', userAId, { userId: userBId })).status, 200);
});

test('users can register and remove their Expo push token without exposing it in profile responses', async () => {
  const token = 'ExpoPushToken[connectx-test-device-123]';
  const register = await fetch(`${baseUrl}/users/me/push-token`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-user': userAId }, body: JSON.stringify({ token }),
  });
  assert.equal(register.status, 200);
  assert.equal(users[0].pushTokens.includes(token), true);
  const profile = await fetch(`${baseUrl}/users/64b000000000000000000001`, { headers: { 'x-test-user': userAId } });
  assert.equal((await profile.json()).user.pushTokens, undefined);
  const invalid = await fetch(`${baseUrl}/users/me/push-token`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-user': userAId }, body: JSON.stringify({ token: 'not-a-push-token' }),
  });
  assert.equal(invalid.status, 400);
  const remove = await fetch(`${baseUrl}/users/me/push-token`, {
    method: 'DELETE', headers: { 'Content-Type': 'application/json', 'x-test-user': userAId }, body: JSON.stringify({ token }),
  });
  assert.equal(remove.status, 200);
  assert.equal(users[0].pushTokens.includes(token), false);
});
