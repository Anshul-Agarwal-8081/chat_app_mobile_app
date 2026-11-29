const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticate, getJwtSecret } = require('../middleware/authenticate');

const bcryptRounds = 12;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    username: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl || '',
    bio: user.bio || '',
    ...(user.lastSeenAt ? { lastSeenAt: user.lastSeenAt } : {}),
  };
}

function accessToken(user, secret) {
  return jwt.sign({}, secret, {
    subject: String(user._id),
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

function createAuthRouter({ UserModel = User, secretProvider = getJwtSecret, authMiddleware } = {}) {
  const router = express.Router();
  const requireAuth = authMiddleware || require('../middleware/authenticate').createAuthenticate(secretProvider);

  router.post('/register', async (request, response, next) => {
    const name = typeof request.body?.name === 'string' ? request.body.name.trim() : '';
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = typeof request.body?.password === 'string' ? request.body.password : '';

    if (!name || name.length > 80 || !emailPattern.test(email) || email.length > 254
      || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return response.status(400).json({
        error: 'Enter a name (up to 80 characters), a valid email, and a password of 8–72 bytes.',
      });
    }

    try {
      const secret = secretProvider();
      const existingUser = await UserModel.findOne({ email }).select('_id');
      if (existingUser) return response.status(409).json({ error: 'An account with this email already exists.' });

      const passwordHash = await bcrypt.hash(password, bcryptRounds);
      const user = await UserModel.create({ name, email, passwordHash });
      return response.status(201).json({ user: publicUser(user), token: accessToken(user, secret) });
    } catch (error) {
      if (error.code === 11000) return response.status(409).json({ error: 'An account with this email already exists.' });
      return next(error);
    }
  });

  router.post('/login', async (request, response, next) => {
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = typeof request.body?.password === 'string' ? request.body.password : '';
    if (!emailPattern.test(email) || email.length > 254 || !password || Buffer.byteLength(password, 'utf8') > 72) {
      return response.status(400).json({ error: 'Enter a valid email and password.' });
    }

    try {
      const secret = secretProvider();
      const user = await UserModel.findOne({ email }).select('+passwordHash');
      if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
        return response.status(401).json({ error: 'Invalid email or password.' });
      }
      return response.json({ user: publicUser(user), token: accessToken(user, secret) });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/me', requireAuth, async (request, response, next) => {
    try {
      const user = await UserModel.findById(request.auth.userId);
      if (!user) return response.status(404).json({ error: 'User not found.' });
      return response.json({ user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

const authRoutes = createAuthRouter();

module.exports = { authRoutes, accessToken, createAuthRouter, publicUser };
