import api from './client';

const authConfig = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

export async function fetchMessages(token, conversationId, { cursor, limit = 30 } = {}) {
  const response = await api.get(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
    ...authConfig(token), params: { limit, ...(cursor ? { cursor } : {}) },
  });
  return response.data;
}

export async function sendMessage(token, conversationId, text, clientMessageId, replyToId, media) {
  const response = await api.post(`/conversations/${encodeURIComponent(conversationId)}/messages`, { text, clientMessageId, ...(replyToId ? { replyToId } : {}), ...(media ? { media } : {}) }, authConfig(token));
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

export async function uploadChatMedia(token, conversationId, asset, onProgress) {
  const data = new FormData();
  data.append('conversationId', conversationId);
  if (asset.file) data.append('file', asset.file, asset.name);
  else data.append('file', { uri: asset.uri, name: asset.name, type: asset.mimeType });
  const response = await api.post('/uploads', data, {
    ...authConfig(token),
    headers: { ...authConfig(token).headers, 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
    onUploadProgress: (event) => { if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100)); },
  });
  return response.data.media;
}
