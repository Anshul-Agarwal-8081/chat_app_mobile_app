import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import api, { API_BASE_URL } from './client';

WebBrowser.maybeCompleteAuthSession();

function randomHex(bytes) {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

function base64Url(value) {
  return value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function beginGoogleSignIn() {
  if (!API_BASE_URL) throw new Error('Set EXPO_PUBLIC_API_URL in the app .env file first.');

  const redirectUri = AuthSession.makeRedirectUri({ path: 'connectx-google' });
  const state = randomHex(await Crypto.getRandomBytesAsync(32));
  const codeVerifier = randomHex(await Crypto.getRandomBytesAsync(32));
  const codeChallenge = base64Url(await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    codeVerifier,
    { encoding: Crypto.CryptoEncoding.BASE64 },
  ));

  const startResponse = await api.get('/auth/google/start', {
    params: { redirect_uri: redirectUri, state, code_challenge: codeChallenge },
  });
  const browserResult = await WebBrowser.openAuthSessionAsync(startResponse.data.authorizationUrl, redirectUri);
  if (browserResult.type === 'cancel' || browserResult.type === 'dismiss') return null;
  if (browserResult.type !== 'success' || !browserResult.url) {
    throw new Error('Google sign-in did not return to ConnectX. Please try again.');
  }

  const callback = new URL(browserResult.url);
  if (callback.searchParams.get('state') !== state) {
    throw new Error('Google sign-in state did not match. Please try again.');
  }
  if (callback.searchParams.get('error') === 'cancelled') return null;
  if (callback.searchParams.has('error')) throw new Error('Google sign-in could not be completed. Please try again.');

  const code = callback.searchParams.get('code');
  if (!code) throw new Error('Google sign-in did not return a login code. Please try again.');
  const exchange = await api.post('/auth/google/exchange', { code, codeVerifier, state });
  return exchange.data;
}
