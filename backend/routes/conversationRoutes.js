const express = require('express');
const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { authenticate } = require('../middleware/authenticate');
const { publicUser } = require('./authRoutes');
const { createConversationMessage, messagePayload, validClientMessageId, validMediaAttachment } = require('../services/messageService');
const { isBlockedPair } = require('../services/blocking');
const { notifyOfflineConversationMembers } = require('../services/pushNotifications');

function privateConversationKey(firstId, secondId) {
  return [String(firstId), String(secondId)].sort().join(':');
}

function encodeCursor(message) {
  return Buffer.from(JSON.stringify({ createdAt: message.createdAt, id: String(message._id) })).toString('base64url');
}

function decodeCursor(value) {
  try {
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const createdAt = new Date(cursor.createdAt);
    if (!mongoose.Types.ObjectId.isValid(cursor.id) || Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: new mongoose.Types.ObjectId(cursor.id) };
  } catch {
    return null;
  }
}

function createConversationRouter({
  ConversationModel = Conversation,
  MessageModel = Message,
  UserModel = User,
  authMiddleware = authenticate,
} = {}) {
  const router = express.Router();
  router.use(authMiddleware);

  async function findParticipantConversation(conversationId, userId) {
    const conversation = await ConversationModel.findById(conversationId);
    if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === String(userId))) {
      return null;
    }
    return conversation;
  }

  router.post('/private', async (request, response, next) => {
    const otherUserId = request.body?.userId;
    const currentUserId = request.auth.userId;
    if (!mongoose.Types.ObjectId.isValid(otherUserId)) return response.status(400).json({ error: 'Invalid user ID.' });
    if (String(otherUserId) === String(currentUserId)) return response.status(400).json({ error: 'You cannot start a chat with yourself.' });

    try {
      const otherUser = await UserModel.findById(otherUserId).select('_id');
      if (!otherUser) return response.status(404).json({ error: 'User not found.' });
      if (await isBlockedPair(UserModel, currentUserId, otherUserId)) return response.status(403).json({ error: 'This private conversation is unavailable.' });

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
      const populated = await ConversationModel.findById(conversation._id).populate('participants', 'name email avatarUrl bio lastSeenAt');
      return response.status(200).json({ conversation: {
        id: String(populated._id),
        type: populated.type,
        participants: populated.participants.map(publicUser),
        updatedAt: populated.updatedAt,
      } });
    } catch (error) { return next(error); }
  });

  async function groupDetails(conversation) {
    const members = await UserModel.find({ _id: { $in: conversation.participants } }).select('name email avatarUrl bio lastSeenAt');
    return {
      id: String(conversation._id), type: 'group', title: conversation.title,
      createdBy: String(conversation.createdBy),
      admins: (conversation.admins || []).map((id) => String(id._id || id)),
      participants: members.map(publicUser), updatedAt: conversation.updatedAt,
    };
  }

  async function findAdminGroup(conversationId, userId) {
    if (!mongoose.Types.ObjectId.isValid(conversationId)) return { error: 400 };
    const conversation = await ConversationModel.findById(conversationId);
    if (!conversation || conversation.type !== 'group'
      || !conversation.participants.some((id) => String(id._id || id) === String(userId))) return { error: 404 };
    if (!(conversation.admins || []).some((id) => String(id._id || id) === String(userId))) return { error: 403 };
    return { conversation };
  }

  router.post('/groups', async (request, response, next) => {
    const title = typeof request.body?.title === 'string' ? request.body.title.trim() : '';
    const submittedIds = request.body?.memberIds;
    if (!title || title.length > 100) return response.status(400).json({ error: 'Group name must be between 1 and 100 characters.' });
    if (!Array.isArray(submittedIds) || submittedIds.length < 1 || submittedIds.length > 49
      || submittedIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) return response.status(400).json({ error: 'Choose between 1 and 49 valid group members.' });
    const memberIds = [...new Set(submittedIds.map(String))].filter((id) => id !== String(request.auth.userId));
    if (memberIds.length === 0) return response.status(400).json({ error: 'A group needs at least one other member.' });
    try {
      const members = await UserModel.find({ _id: { $in: memberIds } }).select('_id');
      if (members.length !== memberIds.length) return response.status(404).json({ error: 'One or more users were not found.' });
      const conversation = await ConversationModel.create({
        type: 'group', title, participants: [request.auth.userId, ...memberIds],
        createdBy: request.auth.userId, admins: [request.auth.userId],
      });
      const details = await groupDetails(conversation);
      for (const memberId of memberIds) request.app.get('io')?.to(`user:${memberId}`).emit('conversation:created', details);
      return response.status(201).json({ group: details });
    } catch (error) { return next(error); }
  });

  router.get('/groups/:conversationId', async (request, response, next) => {
    const { conversationId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) return response.status(400).json({ error: 'Invalid group ID.' });
    try {
      const conversation = await ConversationModel.findById(conversationId);
      if (!conversation || conversation.type !== 'group'
        || !conversation.participants.some((id) => String(id._id || id) === String(request.auth.userId))) return response.status(404).json({ error: 'Group not found.' });
      return response.json({ group: await groupDetails(conversation) });
    } catch (error) { return next(error); }
  });

  router.patch('/groups/:conversationId', async (request, response, next) => {
    const title = typeof request.body?.title === 'string' ? request.body.title.trim() : '';
    if (!title || title.length > 100) return response.status(400).json({ error: 'Group name must be between 1 and 100 characters.' });
    try {
      const result = await findAdminGroup(request.params.conversationId, request.auth.userId);
      if (result.error) return response.status(result.error).json({ error: result.error === 400 ? 'Invalid group ID.' : result.error === 403 ? 'Only group admins can rename this group.' : 'Group not found.' });
      result.conversation.title = title;
      await result.conversation.save();
      const group = await groupDetails(result.conversation);
      request.app.get('io')?.to(`conversation:${String(result.conversation._id)}`).emit('group:updated', group);
      return response.json({ group });
    } catch (error) { return next(error); }
  });

  router.post('/groups/:conversationId/members', async (request, response, next) => {
    const { userId } = request.body || {};
    if (!mongoose.Types.ObjectId.isValid(userId)) return response.status(400).json({ error: 'Invalid member ID.' });
    try {
      const result = await findAdminGroup(request.params.conversationId, request.auth.userId);
      if (result.error) return response.status(result.error).json({ error: result.error === 400 ? 'Invalid group ID.' : result.error === 403 ? 'Only group admins can add members.' : 'Group not found.' });
      const { conversation } = result;
      if (conversation.participants.some((id) => String(id._id || id) === String(userId))) return response.status(409).json({ error: 'This user is already a member.' });
      if (conversation.participants.length >= 50) return response.status(400).json({ error: 'Groups can have at most 50 members.' });
      const member = await UserModel.findById(userId).select('_id');
      if (!member) return response.status(404).json({ error: 'User not found.' });
      conversation.participants.push(userId);
      await conversation.save();
      const group = await groupDetails(conversation);
      const io = request.app.get('io');
      io?.to(`user:${userId}`).emit('conversation:created', group);
      io?.to(`conversation:${String(conversation._id)}`).emit('group:updated', group);
      return response.json({ group });
    } catch (error) { return next(error); }
  });

  router.delete('/groups/:conversationId/members/:userId', async (request, response, next) => {
    const { conversationId, userId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return response.status(400).json({ error: 'Invalid member ID.' });
    try {
      const result = await findAdminGroup(conversationId, request.auth.userId);
      if (result.error) return response.status(result.error).json({ error: result.error === 400 ? 'Invalid group ID.' : result.error === 403 ? 'Only group admins can remove members.' : 'Group not found.' });
      const { conversation } = result;
      if (!conversation.participants.some((id) => String(id._id || id) === String(userId))) return response.status(404).json({ error: 'Member not found.' });
      if (String(conversation.createdBy) === String(userId)) return response.status(400).json({ error: 'The group creator cannot be removed.' });
      if (conversation.participants.length <= 2) return response.status(400).json({ error: 'A group must have at least two members.' });
      conversation.participants = conversation.participants.filter((id) => String(id._id || id) !== String(userId));
      conversation.admins = (conversation.admins || []).filter((id) => String(id._id || id) !== String(userId));
      await conversation.save();
      const io = request.app.get('io');
      await request.app.get('socketHandlers')?.removeFromConversation(userId, conversationId);
      io?.to(`user:${userId}`).emit('group:removed', { conversationId });
      const group = await groupDetails(conversation);
      io?.to(`conversation:${String(conversation._id)}`).emit('group:updated', group);
      return response.json({ group });
    } catch (error) { return next(error); }
  });

  router.get('/', async (request, response, next) => {
    try {
      const conversations = await ConversationModel.find({ participants: request.auth.userId })
        .sort({ updatedAt: -1 })
        .limit(50)
        .populate('participants', 'name email avatarUrl bio lastSeenAt');
      const results = await Promise.all(conversations.map(async (conversation) => {
        const lastMessage = await MessageModel.findOne({ conversation: conversation._id })
          .sort({ createdAt: -1 }).select('text sender createdAt media');
        return {
          id: String(conversation._id),
          type: conversation.type,
          title: conversation.title || '',
          participants: conversation.participants.map(publicUser),
          updatedAt: conversation.updatedAt,
          lastMessage: lastMessage ? {
            text: lastMessage.text,
            media: lastMessage.media || null,
            senderId: String(lastMessage.sender),
            createdAt: lastMessage.createdAt,
          } : null,
          unreadCount: await MessageModel.countDocuments({
            conversation: conversation._id,
            sender: { $ne: request.auth.userId },
            readBy: { $ne: request.auth.userId },
          }),
        };
      }));
      return response.json({ conversations: results });
    } catch (error) { return next(error); }
  });

  router.get('/:conversationId/messages', async (request, response, next) => {
    const { conversationId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) return response.status(400).json({ error: 'Invalid conversation ID.' });
    const requestedLimit = Number(request.query.limit || 30);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 50) {
      return response.status(400).json({ error: 'Message page size must be between 1 and 50.' });
    }
    let cursor;
    if (request.query.cursor !== undefined) {
      cursor = typeof request.query.cursor === 'string' ? decodeCursor(request.query.cursor) : null;
      if (!cursor) return response.status(400).json({ error: 'Invalid message cursor.' });
    }

    try {
      const conversation = await findParticipantConversation(conversationId, request.auth.userId);
      if (!conversation) return response.status(404).json({ error: 'Conversation not found.' });
      const filter = { conversation: conversationId };
      if (cursor) {
        filter.$or = [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ];
      }
      const page = await MessageModel.find(filter).sort({ createdAt: -1, _id: -1 }).limit(requestedLimit + 1).populate('replyTo', 'text sender');
      const hasMore = page.length > requestedLimit;
      const selected = page.slice(0, requestedLimit);
      const nextCursor = hasMore && selected.length ? encodeCursor(selected[selected.length - 1]) : null;
      return response.json({ messages: selected.reverse().map(messagePayload), hasMore, nextCursor });
    } catch (error) { return next(error); }
  });

  router.post('/:conversationId/messages', async (request, response, next) => {
    const { conversationId } = request.params;
    const text = typeof request.body?.text === 'string' ? request.body.text.trim() : '';
    const clientMessageId = request.body?.clientMessageId;
    const replyToId = request.body?.replyToId;
    const media = request.body?.media;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) return response.status(400).json({ error: 'Invalid conversation ID.' });
    if ((!text && !media) || text.length > 5000) return response.status(400).json({ error: 'A message needs text or an attachment; text must be at most 5000 characters.' });
    if (media && !validMediaAttachment(media)) return response.status(400).json({ error: 'Unsupported or invalid attachment.' });
    if (clientMessageId !== undefined && !validClientMessageId(clientMessageId)) {
      return response.status(400).json({ error: 'Invalid client message ID.' });
    }
    if (replyToId !== undefined && replyToId !== null && !mongoose.Types.ObjectId.isValid(replyToId)) return response.status(400).json({ error: 'Invalid reply message ID.' });

    try {
      const conversation = await findParticipantConversation(conversationId, request.auth.userId);
      if (!conversation) return response.status(404).json({ error: 'Conversation not found.' });
      if (conversation.type === 'private') {
        const otherId = conversation.participants.map((participant) => String(participant._id || participant)).find((id) => id !== String(request.auth.userId));
        if (otherId && await isBlockedPair(UserModel, request.auth.userId, otherId)) return response.status(403).json({ error: 'This private conversation is unavailable.' });
      }
      const { message, created } = await createConversationMessage({
        MessageModel, conversation, senderId: request.auth.userId, text, clientMessageId, replyToId, media,
      });
      if (created) {
        conversation.updatedAt = message.createdAt || new Date();
        await conversation.save();
        request.app.get('io')?.to(`conversation:${conversationId}`).emit('message:new', messagePayload(message));
        notifyOfflineConversationMembers({
          UserModel, conversation, message, senderId: request.auth.userId,
          isUserOnline: (userId) => request.app.get('socketHandlers')?.isUserOnline(userId) || false,
        });
        for (const participant of conversation.participants) {
          const participantId = String(participant._id || participant);
          if (participantId === String(request.auth.userId)) continue;
          const unreadCount = await MessageModel.countDocuments({ conversation: conversationId, sender: { $ne: participantId }, readBy: { $ne: participantId } });
          request.app.get('io')?.to(`user:${participantId}`).emit('conversation:unread', { conversationId, unreadCount });
        }
      }
      return response.status(created ? 201 : 200).json({ message: messagePayload(message) });
    } catch (error) { return next(error); }
  });

  router.delete('/:conversationId/messages/:messageId', async (request, response, next) => {
    const { conversationId, messageId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(conversationId) || !mongoose.Types.ObjectId.isValid(messageId)) {
      return response.status(400).json({ error: 'Invalid conversation or message ID.' });
    }

    try {
      const conversation = await findParticipantConversation(conversationId, request.auth.userId);
      if (!conversation) return response.status(404).json({ error: 'Conversation not found.' });
      const message = await MessageModel.findOne({ _id: messageId, conversation: conversationId });
      if (!message) return response.status(404).json({ error: 'Message not found.' });
      if (String(message.sender) !== String(request.auth.userId)) {
        return response.status(403).json({ error: 'Only the sender can delete this message.' });
      }
      await MessageModel.deleteOne({ _id: messageId, conversation: conversationId, sender: request.auth.userId });
      request.app.get('io')?.to(`conversation:${conversationId}`).emit('message:deleted', { conversationId, messageId });
      conversation.updatedAt = new Date();
      await conversation.save();
      return response.json({ deleted: true, messageId });
    } catch (error) { return next(error); }
  });

  router.post('/:conversationId/read', async (request, response, next) => {
    const { conversationId } = request.params;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) return response.status(400).json({ error: 'Invalid conversation ID.' });
    try {
      const conversation = await findParticipantConversation(conversationId, request.auth.userId);
      if (!conversation) return response.status(404).json({ error: 'Conversation not found.' });
      const filter = { conversation: conversationId, sender: { $ne: request.auth.userId }, readBy: { $ne: request.auth.userId } };
      await MessageModel.updateMany(filter, { $addToSet: { deliveredTo: request.auth.userId, readBy: request.auth.userId } });
      const updated = await MessageModel.find({ conversation: conversationId, sender: { $ne: request.auth.userId }, readBy: request.auth.userId }).select('_id conversation deliveredTo readBy');
      updated.forEach((message) => request.app.get('io')?.to(`conversation:${conversationId}`).emit('message:status', {
        conversationId, messageId: String(message._id), deliveredTo: (message.deliveredTo || []).map(String), readBy: (message.readBy || []).map(String),
      }));
      return response.json({ markedRead: updated.length });
    } catch (error) { return next(error); }
  });

  return router;
}

module.exports = { createConversationRouter, conversationRoutes: createConversationRouter(), privateConversationKey, messagePayload, decodeCursor };
