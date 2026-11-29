import api from './client';

const authConfig = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

export async function searchUsers(token, query) {
  const response = await api.get('/users/search', { ...authConfig(token), params: { q: query } });
  return response.data.users;
}

export async function updateProfile(token, changes) {
  const response = await api.patch('/users/me', changes, authConfig(token));
  return response.data.user;
}

export async function fetchConversations(token) {
  const response = await api.get('/conversations', authConfig(token));
  return response.data.conversations;
}

export async function startPrivateConversation(token, userId) {
  const response = await api.post('/conversations/private', { userId }, authConfig(token));
  return response.data.conversation;
}

export async function createGroup(token, title, memberIds) {
  const response = await api.post('/conversations/groups', { title, memberIds }, authConfig(token));
  return response.data.group;
}

export async function fetchGroup(token, conversationId) {
  const response = await api.get(`/conversations/groups/${encodeURIComponent(conversationId)}`, authConfig(token));
  return response.data.group;
}

export async function renameGroup(token, conversationId, title) {
  const response = await api.patch(`/conversations/groups/${encodeURIComponent(conversationId)}`, { title }, authConfig(token));
  return response.data.group;
}

export async function addGroupMember(token, conversationId, userId) {
  const response = await api.post(`/conversations/groups/${encodeURIComponent(conversationId)}/members`, { userId }, authConfig(token));
  return response.data.group;
}

export async function removeGroupMember(token, conversationId, userId) {
  const response = await api.delete(`/conversations/groups/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(userId)}`, authConfig(token));
  return response.data.group;
}

export async function blockUser(token, userId) {
  const response = await api.post(`/users/${encodeURIComponent(userId)}/block`, {}, authConfig(token));
  return response.data;
}

export async function unblockUser(token, userId) {
  const response = await api.delete(`/users/${encodeURIComponent(userId)}/block`, authConfig(token));
  return response.data;
}

export async function fetchBlockedUsers(token) {
  const response = await api.get('/users/blocked', authConfig(token));
  return response.data.users;
}
