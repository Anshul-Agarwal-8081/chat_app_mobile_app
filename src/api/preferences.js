import AsyncStorage from '@react-native-async-storage/async-storage';

const mutedKey = (userId) => `connectx.mutedConversations.${userId}`;
const notificationsKey = (userId) => `connectx.notificationsEnabled.${userId}`;

export async function getMutedConversationIds(userId) {
  if (!userId) return [];
  try {
    const value = await AsyncStorage.getItem(mutedKey(userId));
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export async function setConversationMuted(userId, conversationId, muted) {
  const current = new Set(await getMutedConversationIds(userId));
  if (muted) current.add(conversationId);
  else current.delete(conversationId);
  const value = [...current];
  await AsyncStorage.setItem(mutedKey(userId), JSON.stringify(value));
  return value;
}

export async function getNotificationsEnabled(userId) {
  if (!userId) return false;
  try { return (await AsyncStorage.getItem(notificationsKey(userId))) === 'true'; } catch { return false; }
}

export async function setNotificationsEnabled(userId, enabled) {
  if (!userId) return false;
  await AsyncStorage.setItem(notificationsKey(userId), enabled ? 'true' : 'false');
  return Boolean(enabled);
}

export async function clearUserPreferences(userId) {
  if (!userId) return;
  await AsyncStorage.removeItem(mutedKey(userId));
}
