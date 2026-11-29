import api from './client';

const authConfig = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

export async function fetchMessages(token, conversationId, { cursor, limit = 30 } = {}) {
  const response = await api.get(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
    ...authConfig(token), params: { limit, ...(cursor ? { cursor } : {}) },
  });
  return response.data;
}

export async function sendMessage(token, conversationId, text, clientMessageId, replyToId) {
  const response = await api.post(`/conversations/${encodeURIComponent(conversationId)}/messages`, { text, clientMessageId, ...(replyToId ? { replyToId } : {}) }, authConfig(token));
  return response.data.message;
}

export async function deleteMessage(token, conversationId, messageId) {
  const response = await api.delete(`/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, authConfig(token));
  return response.data;
}

export async function markConversationRead(token, conversationId) {
  const response = await api.post(`/conversations/${encodeURIComponent(conversationId)}/read`, {}, authConfig(token));
  return response.data;
}
