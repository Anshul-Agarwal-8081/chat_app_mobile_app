import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

let activeConversationId = null;
const notifiedMessageIds = new Set();

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export function setActiveConversation(conversationId) {
  activeConversationId = conversationId || null;
}

export function isConversationOpen(conversationId) {
  return Boolean(conversationId && activeConversationId === conversationId);
}

export async function requestNotificationPermission() {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('messages', { name: 'Messages', importance: Notifications.AndroidImportance.DEFAULT, sound: null });
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return Boolean(requested.granted);
}

export async function showMessageNotification({ messageId, conversationId, title, body, isGroup, userId, avatarUrl }) {
  if (Platform.OS === 'web' || isConversationOpen(conversationId) || notifiedMessageIds.has(messageId)) return false;
  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) return false;
  notifiedMessageIds.add(messageId);
  if (notifiedMessageIds.size > 200) notifiedMessageIds.clear();
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: { conversationId, title, isGroup: Boolean(isGroup), userId, avatarUrl }, ...(Platform.OS === 'android' ? { channelId: 'messages' } : {}) },
    trigger: null,
  });
  return true;
}
