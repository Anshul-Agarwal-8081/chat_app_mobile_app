import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import api, { API_BASE_URL } from '../api/client';
import { beginGoogleSignIn } from '../api/googleAuth';
import { connectSocket, disconnectSocket } from '../api/socket';
import { getNotificationsEnabled } from '../api/preferences';
import { registerRemotePushNotifications, unregisterRemotePushNotifications } from '../api/notifications';

const TOKEN_KEY = 'connectx.accessToken';
const USER_KEY = 'connectx.user';
const AuthContext = createContext(null);

async function getStoredItem(key) {
  if (Platform.OS === 'web') return typeof window === 'undefined' ? null : window.sessionStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}

async function setStoredItem(key, value) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') throw new Error('Browser storage is unavailable.');
    window.sessionStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteStoredItem(key) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function clearStoredSession() {
  await Promise.all([
    deleteStoredItem(TOKEN_KEY),
    deleteStoredItem(USER_KEY),
  ]);
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [socket, setSocket] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      disconnectSocket();
      setSocket(null);
      return undefined;
    }
    const currentSocket = connectSocket(token);
    setSocket(currentSocket);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') currentSocket?.connect();
      else currentSocket?.disconnect();
    });
    return () => { appStateSubscription.remove(); disconnectSocket(currentSocket); };
  }, [token]);

  useEffect(() => {
    let active = true;
    if (token && user?.id) {
      getNotificationsEnabled(user.id).then((enabled) => {
        if (active && enabled) registerRemotePushNotifications(token, user.id).catch(() => {});
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [token, user?.id]);

  useEffect(() => {
    if (!token) return undefined;
    const interceptorId = api.interceptors.response.use((response) => response, async (error) => {
      const authorization = error.config?.headers?.Authorization
        || error.config?.headers?.authorization
        || error.config?.headers?.get?.('Authorization');
      if (error.response?.status === 401 && authorization === `Bearer ${token}`) {
        await clearStoredSession().catch(() => {});
        setToken(null);
        setUser(null);
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(interceptorId);
  }, [token]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const [savedToken, savedUser] = await Promise.all([
          getStoredItem(TOKEN_KEY),
          getStoredItem(USER_KEY),
        ]);
        if (!active || !savedToken) return;

        setToken(savedToken);
        if (savedUser) {
          try { setUser(JSON.parse(savedUser)); } catch { setUser(null); }
        }

        if (API_BASE_URL) {
          try {
            const response = await api.get('/auth/me', authHeaders(savedToken));
            if (active) {
              setUser(response.data.user);
              await setStoredItem(USER_KEY, JSON.stringify(response.data.user));
            }
          } catch (error) {
            if (error.response?.status === 401) {
              await clearStoredSession();
              if (active) { setToken(null); setUser(null); }
            }
          }
        }
      } catch {
        if (active) { setToken(null); setUser(null); }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    restoreSession();
    return () => { active = false; };
  }, []);

  async function saveSession(session) {
    try {
      await setStoredItem(TOKEN_KEY, session.token);
      await setStoredItem(USER_KEY, JSON.stringify(session.user));
    } catch {
      await clearStoredSession().catch(() => {});
      throw new Error('Could not securely save your sign-in. Please try again.');
    }
    setToken(session.token);
    setUser(session.user);
  }

  async function signIn({ email, password }) {
    if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_URL in the app .env file first.');
    const response = await api.post('/auth/login', { email, password });
    await saveSession(response.data);
  }

  async function signUp({ name, email, password }) {
    if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_URL in the app .env file first.');
    const response = await api.post('/auth/register', { name, email, password });
    await saveSession(response.data);
  }

  async function signInWithGoogle() {
    const session = await beginGoogleSignIn();
    if (!session) return false;
    await saveSession(session);
    return true;
  }

  async function logout() {
    if (token && user?.id) await unregisterRemotePushNotifications(token, user.id).catch(() => {});
    await clearStoredSession().catch(() => {});
    setToken(null);
    setUser(null);
  }

  async function updateUser(updatedUser) {
    await setStoredItem(USER_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
  }

  async function refreshProfile() {
    if (!token || !API_BASE_URL) return null;
    const response = await api.get('/auth/me', authHeaders(token));
    await updateUser(response.data.user);
    return response.data.user;
  }

  const value = useMemo(() => ({ token, user, socket, isLoading, signIn, signUp, signInWithGoogle, logout, updateUser, refreshProfile }), [token, user, socket, isLoading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
