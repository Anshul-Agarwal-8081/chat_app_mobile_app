const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EXPO_PUSH_URL, notifyOfflineConversationMembers } = require('../services/pushNotifications');

function query(value) {
  return { select() { return this; }, then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); } };
}

test('Expo push service receives notifications only for offline conversation members', async () => {
  const users = [
    { _id: 'sender', name: 'Sender', avatarUrl: '', pushTokens: [] },
    { _id: 'online', name: 'Online', pushTokens: ['ExpoPushToken[online-device]'] },
    { _id: 'offline', name: 'Offline', pushTokens: ['ExpoPushToken[offline-device]'] },
  ];
  const UserModel = {
    find(filter) { return query(users.filter((user) => filter._id.$in.includes(user._id))); },
    findById(id) { return query(users.find((user) => user._id === id)); },
  };
  const requests = [];
  await notifyOfflineConversationMembers({
    UserModel,
    conversation: { _id: 'conversation-1', type: 'private', participants: ['sender', 'online', 'offline'] },
    message: { text: 'Hello from ConnectX' },
    senderId: 'sender',
    isUserOnline: (userId) => userId === 'online',
    fetchImpl: async (url, options) => { requests.push({ url, payload: JSON.parse(options.body) }); return { ok: true }; },
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, EXPO_PUSH_URL);
  assert.equal(requests[0].payload.length, 1);
  assert.equal(requests[0].payload[0].to, 'ExpoPushToken[offline-device]');
  assert.equal(requests[0].payload[0].title, 'Sender');
  assert.equal(requests[0].payload[0].data.conversationId, 'conversation-1');
});
