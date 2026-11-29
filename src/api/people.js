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
