const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { io: socketClient } = require('socket.io-client');
const { createSocketHandlers } = require('../socket');

const secret = 'connectx-socket-test-secret-at-least-32';
const userA = '64b000000000000000000001';
const userB = '64b000000000000000000002';
const conversationId = '64c000000000000000000001';
const users = new Set([userA, userB]);
const messages = [];
let nextId = 1;
let server;
let io;
let url;
let a;
let b;

function query(value) { return { select() { return this; }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } }; }
const UserModel = { findById(id) { return query(users.has(String(id)) ? { _id: String(id) } : null); } };
const ConversationModel = { findById(id) { return query(String(id) === conversationId ? { _id: conversationId, type: 'private', participants: [userA, userB], save: async () => {} } : null); } };
const MessageModel = {
  async create(fields) {
    const message = { _id: `64d0000000000000000000${String(nextId++).padStart(2, '0')}`, createdAt: new Date(), deliveredTo: [], readBy: [], reactions: [], save: async function save() {}, ...fields };
    messages.push(message); return message;
  },
  findOne(filter) { return query(messages.find((message) => (!filter._id || message._id === String(filter._id)) && (!filter.clientMessageId || message.clientMessageId === filter.clientMessageId) && (!filter.conversation || message.conversation === String(filter.conversation))) || null); },
  async updateOne(filter, update) { const message = messages.find((item) => item._id === String(filter._id)); if (message) for (const key of Object.keys(update.$addToSet || {})) { const value = String(update.$addToSet[key]); if (!message[key].includes(value)) message[key].push(value); } },
  async updateMany(filter, update) { for (const message of messages) if (message.conversation === String(filter.conversation) && message._id === String(filter._id?.$in?.[0]) && message.sender !== String(filter.sender?.$ne)) for (const key of Object.keys(update.$addToSet || {})) { const value = String(update.$addToSet[key]); if (!message[key].includes(value)) message[key].push(value); } },
  find(filter) { const found = messages.filter((message) => message.conversation === String(filter.conversation) && filter._id?.$in?.includes(message._id)); return { select() { return this; }, then(resolve, reject) { return Promise.resolve(found).then(resolve, reject); } }; },
  countDocuments(filter) { return Promise.resolve(messages.filter((message) => message.conversation === String(filter.conversation) && (!filter.sender?.$ne || message.sender !== String(filter.sender.$ne)) && (!filter.readBy?.$ne || !message.readBy.includes(String(filter.readBy.$ne)))).length); },
  async deleteOne(filter) { const index = messages.findIndex((message) => message._id === String(filter._id) && message.conversation === String(filter.conversation) && message.sender === String(filter.sender)); if (index < 0) return { deletedCount: 0 }; messages.splice(index, 1); return { deletedCount: 1 }; },
};

function waitFor(socket, event) { return new Promise((resolve) => socket.once(event, resolve)); }
function connect(userId) { return new Promise((resolve, reject) => { const client = socketClient(url, { auth: { token: jwt.sign({ sub: userId }, secret) }, reconnection: false }); client.once('connect', () => resolve(client)); client.once('connect_error', reject); }); }

before(async () => {
  server = http.createServer();
  io = new Server(server, { cors: { origin: '*' } });
  createSocketHandlers(io, { UserModel, ConversationModel, MessageModel, secretProvider: () => secret });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
  [a, b] = await Promise.all([connect(userA), connect(userB)]);
  await Promise.all([a, b].map((client) => new Promise((resolve) => client.emit('conversation:join', { conversationId }, resolve))));
});

after(async () => {
  a?.disconnect(); b?.disconnect();
  if (io) await new Promise((resolve) => io.close(resolve));
});

test('authenticated participants exchange a persistent message once and update read status', async () => {
  const typingUpdate = waitFor(b, 'typing:update');
  a.emit('typing:start', { conversationId });
  assert.equal((await typingUpdate).typing, true);

  const incoming = waitFor(b, 'message:new');
  const acknowledgement = new Promise((resolve) => a.emit('message:send', { conversationId, text: 'Hello in real time', clientMessageId: 'client-message-0001' }, resolve));
  const [message, sent] = await Promise.all([incoming, acknowledgement]);
  assert.equal(sent.ok, true);
  assert.equal(message.text, 'Hello in real time');
  assert.equal(messages.length, 1);

  const duplicateAck = await new Promise((resolve) => a.emit('message:send', { conversationId, text: 'Hello in real time', clientMessageId: 'client-message-0001' }, resolve));
  assert.equal(duplicateAck.created, false);
  assert.equal(messages.length, 1);

  const statusEvent = waitFor(a, 'message:status');
  const readAck = await new Promise((resolve) => b.emit('messages:read', { conversationId, messageIds: [message.id] }, resolve));
  assert.equal(readAck.ok, true);
  const status = await statusEvent;
  assert.deepEqual(status.readBy, [userA, userB]);
  assert.deepEqual(status.deliveredTo, [userA, userB]);

  const reactionEvent = waitFor(b, 'message:reaction');
  const reaction = await new Promise((resolve) => a.emit('message:react', { conversationId, messageId: message.id, emoji: '❤️' }, resolve));
  assert.equal(reaction.ok, true);
  assert.deepEqual((await reactionEvent).reactions, [{ userId: userA, emoji: '❤️' }]);

  const deletionEvent = waitFor(b, 'message:deleted');
  const forbiddenDelete = await new Promise((resolve) => b.emit('message:delete', { conversationId, messageId: message.id }, resolve));
  assert.equal(forbiddenDelete.ok, false);
  const deleted = await new Promise((resolve) => a.emit('message:delete', { conversationId, messageId: message.id }, resolve));
  assert.equal(deleted.ok, true);
  assert.equal((await deletionEvent).messageId, message.id);

  const offline = waitFor(a, 'presence:update', (event) => event.userId === userB && event.online === false);
  b.disconnect();
  assert.equal((await offline).conversationId, conversationId);
});
