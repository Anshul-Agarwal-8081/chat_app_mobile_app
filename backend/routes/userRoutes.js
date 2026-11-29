const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const { authenticate } = require('../middleware/authenticate');
const { publicUser } = require('./authRoutes');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const expoPushTokenPattern = /^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/;
const validImageUrl = (value) => {
  if (!value) return true;
  try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; }
};

function createUserRouter({ UserModel = User, ConversationModel = Conversation, authMiddleware = authenticate } = {}) {
  const router = express.Router();
  router.use(authMiddleware);

  router.patch('/me', async (request, response, next) => {
    const body = request.body || {};
    const name = typeof body.username === 'string' ? body.username.trim()
      : typeof body.name === 'string' ? body.name.trim() : undefined;
    const bio = typeof body.bio === 'string' ? body.bio.trim() : undefined;
    const avatarUrl = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : undefined;

    if (name === undefined && bio === undefined && avatarUrl === undefined) {
      return response.status(400).json({ error: 'Provide a username, bio, or profile picture URL to update.' });
    }
    if (name !== undefined && (!name || name.length > 80)) {
      return response.status(400).json({ error: 'Username must be between 1 and 80 characters.' });
    }
    if (bio !== undefined && bio.length > 280) {
      return response.status(400).json({ error: 'Bio must be 280 characters or fewer.' });
    }
    if (avatarUrl !== undefined && (avatarUrl.length > 2048 || !validImageUrl(avatarUrl))) {
      return response.status(400).json({ error: 'Profile picture must be a valid HTTP or HTTPS URL.' });
    }

    try {
      const user = await UserModel.findById(request.auth.userId);
      if (!user) return response.status(404).json({ error: 'User not found.' });
      if (name !== undefined) user.name = name;
      if (bio !== undefined) user.bio = bio;
      if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
      await user.save();
      return response.json({ user: publicUser(user) });
    } catch (error) { return next(error); }
  });

  router.put('/me/push-token', async (request, response, next) => {
    const pushToken = typeof request.body?.token === 'string' ? request.body.token.trim() : '';
    if (pushToken.length > 256 || !expoPushTokenPattern.test(pushToken)) {
      return response.status(400).json({ error: 'Provide a valid Expo push token.' });
    }
    try {
      const user = await UserModel.findById(request.auth.userId);
      if (!user) return response.status(404).json({ error: 'User not found.' });
      const tokens = (user.pushTokens || []).filter((value) => value !== pushToken);
      tokens.push(pushToken);
      user.pushTokens = tokens.slice(-10);
      await user.save();
      return response.json({ registered: true });
    } catch (error) { return next(error); }
  });

  router.delete('/me/push-token', async (request, response, next) => {
    const pushToken = typeof request.body?.token === 'string' ? request.body.token.trim() : '';
    if (pushToken.length > 256 || !expoPushTokenPattern.test(pushToken)) {
      return response.status(400).json({ error: 'Provide a valid Expo push token.' });
    }
    try {
      const user = await UserModel.findById(request.auth.userId);
      if (!user) return response.status(404).json({ error: 'User not found.' });
      user.pushTokens = (user.pushTokens || []).filter((value) => value !== pushToken);
      await user.save();
      return response.json({ removed: true });
    } catch (error) { return next(error); }
  });

  router.get('/search', async (request, response, next) => {
    const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
    if (query.length < 2) return response.json({ users: [] });
    if (query.length > 100) return response.status(400).json({ error: 'Search must be 100 characters or fewer.' });

    try {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const users = await UserModel.find({
        _id: { $ne: request.auth.userId },
        $or: [
          { name: { $regex: escaped, $options: 'i' } },
          { email: { $regex: escaped, $options: 'i' } },
        ],
      }).select('name email avatarUrl bio lastSeenAt').sort({ name: 1 }).limit(30);
      return response.json({ users: users.map(publicUser) });
    } catch (error) { return next(error); }
  });

  router.get('/blocked', async (request, response, next) => {
    try {
      const current = await UserModel.findById(request.auth.userId).select('blockedUsers');
      const users = await UserModel.find({ _id: { $in: current?.blockedUsers || [] } }).select('name email avatarUrl bio');
      return response.json({ users: users.map(publicUser) });
    } catch (error) { return next(error); }
  });

  router.get('/:userId', async (request, response, next) => {
    const { userId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return response.status(400).json({ error: 'Invalid user ID.' });
    try {
      const user = await UserModel.findById(userId).select('name email avatarUrl bio lastSeenAt');
      if (!user) return response.status(404).json({ error: 'User not found.' });
      return response.json({ user: publicUser(user) });
    } catch (error) { return next(error); }
  });

  router.post('/:userId/block', async (request, response, next) => {
    const { userId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return response.status(400).json({ error: 'Invalid user ID.' });
    if (String(userId) === String(request.auth.userId)) return response.status(400).json({ error: 'You cannot block yourself.' });
    try {
      const [current, target] = await Promise.all([UserModel.findById(request.auth.userId), UserModel.findById(userId)]);
      if (!target) return response.status(404).json({ error: 'User not found.' });
      if (!current.blockedUsers.some((id) => String(id) === String(userId))) current.blockedUsers.push(userId);
      await current.save();
      const conversation = await ConversationModel.findOne({ type: 'private', participants: { $all: [request.auth.userId, userId], $size: 2 } });
      if (conversation) {
        await request.app.get('socketHandlers')?.removeFromConversation(request.auth.userId, conversation._id);
        await request.app.get('socketHandlers')?.removeFromConversation(userId, conversation._id);
      }
      request.app.get('io')?.to(`user:${userId}`).emit('user:blocked', { userId: request.auth.userId });
      return response.json({ blocked: true });
    } catch (error) { return next(error); }
  });

  router.delete('/:userId/block', async (request, response, next) => {
    const { userId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return response.status(400).json({ error: 'Invalid user ID.' });
    try {
      const current = await UserModel.findById(request.auth.userId);
      if (!current) return response.status(404).json({ error: 'User not found.' });
      current.blockedUsers = current.blockedUsers.filter((id) => String(id) !== String(userId));
      await current.save();
      return response.json({ blocked: false });
    } catch (error) { return next(error); }
  });

  return router;
}

module.exports = { createUserRouter, userRoutes: createUserRouter() };
