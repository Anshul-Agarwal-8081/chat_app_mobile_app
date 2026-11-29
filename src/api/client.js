import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

function cleanUrl(value) {
  return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

function getMetroHost() {
  try {
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) return new URL(hostUri.includes('://') ? hostUri : `http://${hostUri}`).hostname;
    return '';
  } catch {
    return '';
  }
}

function resolveApiBaseUrl() {
  const configuredUrl = cleanUrl(process.env.EXPO_PUBLIC_API_URL);
  if (Platform.OS === 'web') return configuredUrl;

  const nativeOverride = cleanUrl(process.env.EXPO_PUBLIC_API_URL_NATIVE);
  if (nativeOverride) return nativeOverride;
  if (!configuredUrl) return '';

  try {
    const apiUrl = new URL(configuredUrl);
    if (!['localhost', '127.0.0.1', '::1'].includes(apiUrl.hostname)) return configuredUrl;
    const metroHost = getMetroHost();
    if (!metroHost || ['localhost', '127.0.0.1', '::1'].includes(metroHost)) return configuredUrl;
    apiUrl.hostname = metroHost;
    return apiUrl.toString().replace(/\/+$/, '');
  } catch {
    return configuredUrl;
  }
}

export const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: { Accept: 'application/json' },
});

export default api;
