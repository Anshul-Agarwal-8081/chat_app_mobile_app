import { Platform } from 'react-native';
import Constants, { AppOwnership } from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import api from './client';

let activeConversationId = null;
const notifiedMessageIds = new Set();
const remoteTokenKey = (userId) => `connectx.remotePushToken.${userId}`;

export function isExpoGo() {
  // executionEnvironment.StoreClient also describes development clients, so ownership is needed to distinguish Expo Go.
  return Platform.OS !== 'web' && Constants.appOwnership === AppOwnership.Expo;
}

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

export async function registerRemotePushNotifications(authToken, userId) {
  // Expo Go on Android does not provide remote push tokens. Keep local notification APIs usable there.
  if (Platform.OS === 'web' || isExpoGo() || !authToken || !userId) return false;
  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) return false;

  const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error('ConnectX is missing its EAS project ID for push notifications.');
  const expoPushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api.put('/users/me/push-token', { token: expoPushToken }, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  await AsyncStorage.setItem(remoteTokenKey(userId), expoPushToken);
  return true;
}

export async function unregisterRemotePushNotifications(authToken, userId) {
  if (!authToken || !userId || isExpoGo()) return false;
  const expoPushToken = await AsyncStorage.getItem(remoteTokenKey(userId));
  if (!expoPushToken) return false;
  await api.delete('/users/me/push-token', {
    headers: { Authorization: `Bearer ${authToken}` },
    data: { token: expoPushToken },
  });
  await AsyncStorage.removeItem(remoteTokenKey(userId));
  return true;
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
