import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import api, { API_BASE_URL } from '../api/client';
import { beginGoogleSignIn } from '../api/googleAuth';

const TOKEN_KEY = 'connectx.accessToken';
const USER_KEY = 'connectx.user';
const AuthContext = createContext(null);

function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function clearStoredSession() {
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const [savedToken, savedUser] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(USER_KEY),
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
              await SecureStore.setItemAsync(USER_KEY, JSON.stringify(response.data.user));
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
      await SecureStore.setItemAsync(TOKEN_KEY, session.token);
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(session.user));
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
    await clearStoredSession().catch(() => {});
    setToken(null);
    setUser(null);
  }

  const value = useMemo(() => ({ token, user, isLoading, signIn, signUp, signInWithGoogle, logout }), [token, user, isLoading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
