const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const GoogleLoginCode = require('../models/GoogleLoginCode');
const { accessToken, publicUser } = require('./authRoutes');
const { getJwtSecret } = require('../middleware/authenticate');

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function matches(left, right) {
  const leftBuffer = Buffer.from(left || '');
  const rightBuffer = Buffer.from(right || '');
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function validClientRedirect(value) {
  try {
    const uri = new URL(value);
    const hostname = uri.hostname.toLowerCase();
    const privateIpv4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);
    const localHost = ['localhost', '127.0.0.1', '::1'].includes(hostname) || privateIpv4;
    const expoHost = hostname === 'u.expo.dev' || hostname.endsWith('.exp.direct') || hostname.endsWith('.expo.dev');
    return ['exp:', 'exps:'].includes(uri.protocol)
      && (localHost || expoHost)
      && uri.pathname.includes('/--/connectx-google')
      && !uri.username && !uri.password && !uri.search && !uri.hash;
  } catch {
    return false;
  }
}

function googleConfigFromEnv() {
  const config = {
    clientId: process.env.GOOGLE_WEB_CLIENT_ID,
    clientSecret: process.env.GOOGLE_WEB_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI,
  };
  return Object.values(config).every(Boolean) ? config : null;
}

function createGoogleAuthRouter({
  UserModel = User,
  CodeModel = GoogleLoginCode,
  secretProvider = getJwtSecret,
  configProvider = googleConfigFromEnv,
  googleClientFactory = (config) => new OAuth2Client(config.clientId, config.clientSecret, config.redirectUri),
} = {}) {
  const router = express.Router();

  router.get('/start', (request, response, next) => {
    const redirectUri = request.query.redirect_uri;
    const clientState = request.query.state;
    const codeChallenge = request.query.code_challenge;
    if (!validClientRedirect(redirectUri)
      || typeof clientState !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(clientState)
      || typeof codeChallenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) {
      return response.status(400).json({ error: 'Invalid Google sign-in request.' });
    }

    const config = configProvider();
    if (!config) return response.status(503).json({ error: 'Google sign-in is not configured on the backend.' });

    try {
      const signedState = jwt.sign({
        purpose: 'connectx-google-login',
        redirectUri,
        clientState,
        codeChallenge,
      }, secretProvider(), { expiresIn: '10m' });
      const authorizationUrl = googleClientFactory(config).generateAuthUrl({
        access_type: 'online',
        scope: ['openid', 'email', 'profile'],
        prompt: 'select_account',
        state: signedState,
      });
      return response.json({ authorizationUrl });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/callback', async (request, response, next) => {
    let state;
    try {
      state = jwt.verify(request.query.state, secretProvider());
      if (typeof state === 'string' || state.purpose !== 'connectx-google-login' || !validClientRedirect(state.redirectUri)) {
        return response.status(400).send('Invalid Google sign-in state.');
      }
    } catch {
      return response.status(400).send('Invalid or expired Google sign-in state.');
    }

    const redirectToApp = (params) => {
      const callback = new URL(state.redirectUri);
      Object.entries({ ...params, state: state.clientState }).forEach(([key, value]) => callback.searchParams.set(key, value));
      return response.redirect(302, callback.toString());
    };

    if (request.query.error === 'access_denied') return redirectToApp({ error: 'cancelled' });
    if (typeof request.query.code !== 'string') return redirectToApp({ error: 'google_login_failed' });

    try {
      const config = configProvider();
      if (!config) return redirectToApp({ error: 'google_login_failed' });
      const googleClient = googleClientFactory(config);
      const { tokens } = await googleClient.getToken(request.query.code);
      if (!tokens.id_token) return redirectToApp({ error: 'google_login_failed' });

      const ticket = await googleClient.verifyIdToken({ idToken: tokens.id_token, audience: config.clientId });
      const identity = ticket.getPayload();
      if (!identity?.sub || !identity.email || identity.email_verified !== true) {
        return redirectToApp({ error: 'google_login_failed' });
      }

      const email = identity.email.trim().toLowerCase();
      let user = await UserModel.findOne({ googleId: identity.sub });
      if (!user) {
        user = await UserModel.findOne({ email });
        if (user) {
          if (user.googleId && user.googleId !== identity.sub) return redirectToApp({ error: 'google_login_failed' });
          user.googleId = identity.sub;
          if (!user.avatarUrl && identity.picture) user.avatarUrl = identity.picture;
          await user.save();
        } else {
          try {
            user = await UserModel.create({
              name: String(identity.name || email.split('@')[0]).trim().slice(0, 80),
              email,
              googleId: identity.sub,
              avatarUrl: identity.picture || '',
            });
          } catch (error) {
            if (error.code !== 11000) throw error;
            user = await UserModel.findOne({ googleId: identity.sub });
            if (!user) {
              user = await UserModel.findOne({ email });
              if (!user || (user.googleId && user.googleId !== identity.sub)) throw error;
              user.googleId = identity.sub;
              await user.save();
            }
          }
        }
      }

      const exchangeCode = randomBytes(32).toString('base64url');
      await CodeModel.create({
        codeHash: hash(exchangeCode),
        user: user._id,
        codeChallenge: state.codeChallenge,
        clientState: state.clientState,
        expiresAt: new Date(Date.now() + 2 * 60 * 1000),
      });
      return redirectToApp({ code: exchangeCode });
    } catch (error) {
      return redirectToApp({ error: 'google_login_failed' });
    }
  });

  router.post('/exchange', async (request, response, next) => {
    const { code, codeVerifier, state: clientState } = request.body || {};
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{40,64}$/.test(code)
      || typeof codeVerifier !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(codeVerifier)
      || typeof clientState !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(clientState)) {
      return response.status(400).json({ error: 'Invalid Google sign-in response.' });
    }

    try {
      const record = await CodeModel.findOne({ codeHash: hash(code), expiresAt: { $gt: new Date() } });
      const challenge = createHash('sha256').update(codeVerifier).digest('base64url');
      if (!record || !matches(record.clientState, clientState) || !matches(record.codeChallenge, challenge)) {
        return response.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
      }

      const consumed = await CodeModel.findOneAndDelete({ _id: record._id, expiresAt: { $gt: new Date() } });
      if (!consumed) return response.status(401).json({ error: 'Google sign-in code has expired or was already used.' });

      const user = await UserModel.findById(consumed.user);
      if (!user) return response.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
      const secret = secretProvider();
      return response.json({ user: publicUser(user), token: accessToken(user, secret) });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

const googleAuthRoutes = createGoogleAuthRouter();

module.exports = { googleAuthRoutes, createGoogleAuthRouter, validClientRedirect };
