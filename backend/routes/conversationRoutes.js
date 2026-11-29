const express = require('express');
const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { authenticate } = require('../middleware/authenticate');
const { publicUser } = require('./authRoutes');

function privateConversationKey(firstId, secondId) {
  return [String(firstId), String(secondId)].sort().join(':');
}

function createConversationRouter({
  ConversationModel = Conversation,
  MessageModel = Message,
  UserModel = User,
  authMiddleware = authenticate,
} = {}) {
  const router = express.Router();
  router.use(authMiddleware);

  router.post('/private', async (request, response, next) => {
    const otherUserId = request.body?.userId;
    const currentUserId = request.auth.userId;
    if (!mongoose.Types.ObjectId.isValid(otherUserId)) return response.status(400).json({ error: 'Invalid user ID.' });
    if (String(otherUserId) === String(currentUserId)) return response.status(400).json({ error: 'You cannot start a chat with yourself.' });

    try {
      const otherUser = await UserModel.findById(otherUserId).select('_id');
      if (!otherUser) return response.status(404).json({ error: 'User not found.' });

      const privateKey = privateConversationKey(currentUserId, otherUserId);
      let conversation = await ConversationModel.findOne({ type: 'private', privateKey });
      if (!conversation) {
        conversation = await ConversationModel.findOne({
          type: 'private', participants: { $all: [currentUserId, otherUserId], $size: 2 },
        });
        if (conversation) {
          conversation.privateKey = privateKey;
          try { await conversation.save(); } catch (error) { if (error.code !== 11000) throw error; }
        }
      }
      if (!conversation) {
        try {
          conversation = await ConversationModel.create({ type: 'private', privateKey, participants: [currentUserId, otherUserId] });
        } catch (error) {
          if (error.code !== 11000) throw error;
          conversation = await ConversationModel.findOne({ type: 'private', privateKey });
          if (!conversation) throw error;
        }
      }
      const populated = await ConversationModel.findById(conversation._id).populate('participants', 'name email avatarUrl bio');
      return response.status(200).json({ conversation: {
        id: String(populated._id),
        type: populated.type,
        participants: populated.participants.map(publicUser),
        updatedAt: populated.updatedAt,
      } });
    } catch (error) { return next(error); }
  });

  router.get('/', async (request, response, next) => {
    try {
      const conversations = await ConversationModel.find({ participants: request.auth.userId })
        .sort({ updatedAt: -1 })
        .populate('participants', 'name email avatarUrl bio');
      const results = await Promise.all(conversations.map(async (conversation) => {
        const lastMessage = await MessageModel.findOne({ conversation: conversation._id })
          .sort({ createdAt: -1 }).select('text sender createdAt');
        return {
          id: String(conversation._id),
          type: conversation.type,
          title: conversation.title || '',
          participants: conversation.participants.map(publicUser),
          updatedAt: conversation.updatedAt,
          lastMessage: lastMessage ? {
            text: lastMessage.text,
            senderId: String(lastMessage.sender),
            createdAt: lastMessage.createdAt,
          } : null,
        };
      }));
      return response.json({ conversations: results });
    } catch (error) { return next(error); }
  });

  return router;
}

module.exports = { createConversationRouter, conversationRoutes: createConversationRouter(), privateConversationKey };
