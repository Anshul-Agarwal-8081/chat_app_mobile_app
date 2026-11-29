const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Conversation = require('./models/Conversation');
const Message = require('./models/Message');
const User = require('./models/User');
const { getJwtSecret } = require('./middleware/authenticate');
const { createConversationMessage, messagePayload, validClientMessageId, validMediaAttachment } = require('./services/messageService');
const { isBlockedPair } = require('./services/blocking');
const { notifyOfflineConversationMembers } = require('./services/pushNotifications');

const conversationRoom = (conversationId) => `conversation:${conversationId}`;
const userRoom = (userId) => `user:${userId}`;
const reactionEmojis = new Set(['❤️', '😂', '👍', '😮', '😢', '🔥']);

function statusPayload(message) {
  return {
    conversationId: String(message.conversation),
    messageId: String(message._id),
    deliveredTo: (message.deliveredTo || []).map(String),
    readBy: (message.readBy || []).map(String),
  };
}

function createSocketHandlers(io, {
  ConversationModel = Conversation,
  MessageModel = Message,
  UserModel = User,
  secretProvider = getJwtSecret,
} = {}) {
  const socketsByUser = new Map();
  const joinedRoomsByUser = new Map();

  function trackRoomMembership(userId, conversationId, increment) {
    const rooms = joinedRoomsByUser.get(userId) || new Map();
    const count = rooms.get(conversationId) || 0;
    const nextCount = count + increment;
    if (nextCount > 0) rooms.set(conversationId, nextCount);
    else rooms.delete(conversationId);
    if (rooms.size > 0) joinedRoomsByUser.set(userId, rooms);
    else joinedRoomsByUser.delete(userId);
    return { wasOfflineInRoom: count === 0, isOfflineInRoom: nextCount <= 0 };
  }

  async function removeFromConversation(userId, conversationId) {
    const sockets = await io.in(userRoom(String(userId))).fetchSockets();
    for (const socket of sockets) {
      if (!socket.data.joinedConversations?.has(String(conversationId))) continue;
      socket.data.joinedConversations.delete(String(conversationId));
      await socket.leave(conversationRoom(conversationId));
      const membership = trackRoomMembership(String(userId), String(conversationId), -1);
      if (membership.isOfflineInRoom) socket.to(conversationRoom(conversationId)).emit('presence:update', { conversationId: String(conversationId), userId: String(userId), online: false, lastSeenAt: new Date() });
    }
  }

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) return next(new Error('Authentication required.'));
    try {
      const payload = jwt.verify(token, secretProvider());
      if (typeof payload === 'string' || !payload.sub || !mongoose.Types.ObjectId.isValid(payload.sub)) {
        return next(new Error('Invalid or expired access token.'));
      }
      const user = await UserModel.findById(payload.sub).select('_id');
      if (!user) return next(new Error('Invalid or expired access token.'));
      socket.data.userId = String(user._id);
      return next();
    } catch {
      return next(new Error('Invalid or expired access token.'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    const userSockets = socketsByUser.get(userId) || new Set();
    userSockets.add(socket.id);
    socketsByUser.set(userId, userSockets);
    socket.join(userRoom(userId));
    socket.data.joinedConversations = new Set();

    socket.on('conversation:join', async (payload = {}, acknowledge = () => {}) => {
      const conversationId = payload.conversationId;
      if (!mongoose.Types.ObjectId.isValid(conversationId)) return acknowledge({ ok: false, error: 'Invalid conversation ID.' });
      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) {
          return acknowledge({ ok: false, error: 'Conversation not found.' });
        }
        if (conversation.type === 'private') {
          const otherId = conversation.participants.map((participant) => String(participant._id || participant)).find((participantId) => participantId !== userId);
          if (otherId && await isBlockedPair(UserModel, userId, otherId)) return acknowledge({ ok: false, error: 'This private conversation is unavailable.' });
        }
        const room = conversationRoom(conversationId);
        await socket.join(room);
        const normalizedConversationId = String(conversationId);
        if (!socket.data.joinedConversations.has(normalizedConversationId)) {
          socket.data.joinedConversations.add(normalizedConversationId);
          const membership = trackRoomMembership(userId, normalizedConversationId, 1);
          if (membership.wasOfflineInRoom) socket.to(room).emit('presence:update', { conversationId: normalizedConversationId, userId, online: true });
        }
        const onlineUserIds = conversation.participants
          .map((participant) => String(participant._id || participant))
          .filter((participantId) => socketsByUser.has(participantId));
        return acknowledge({ ok: true, onlineUserIds });
      } catch {
        return acknowledge({ ok: false, error: 'Could not join conversation.' });
      }
    });

    socket.on('conversation:leave', (payload = {}) => {
      const conversationId = String(payload.conversationId || '');
      if (!socket.data.joinedConversations.has(conversationId)) return;
      socket.data.joinedConversations.delete(conversationId);
      socket.leave(conversationRoom(conversationId));
      const membership = trackRoomMembership(userId, conversationId, -1);
      if (membership.isOfflineInRoom) socket.to(conversationRoom(conversationId)).emit('presence:update', { conversationId, userId, online: false, lastSeenAt: new Date() });
    });

    socket.on('message:send', async (payload = {}, acknowledge = () => {}) => {
      const { conversationId, clientMessageId, replyToId } = payload;
      const text = typeof payload.text === 'string' ? payload.text.trim() : '';
      const media = payload.media;
      if (!mongoose.Types.ObjectId.isValid(conversationId)) return acknowledge({ ok: false, error: 'Invalid conversation ID.' });
      if ((!text && !media) || text.length > 5000) return acknowledge({ ok: false, error: 'Message needs text or a valid attachment.' });
      if (media && !validMediaAttachment(media)) return acknowledge({ ok: false, error: 'Unsupported or invalid attachment.' });
      if (!validClientMessageId(clientMessageId)) return acknowledge({ ok: false, error: 'Invalid client message ID.' });

      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) {
          return acknowledge({ ok: false, error: 'Conversation not found.' });
        }
        if (conversation.type === 'private') {
          const otherId = conversation.participants.map((participant) => String(participant._id || participant)).find((participantId) => participantId !== userId);
          if (otherId && await isBlockedPair(UserModel, userId, otherId)) return acknowledge({ ok: false, error: 'This private conversation is unavailable.' });
        }
        if (replyToId && !mongoose.Types.ObjectId.isValid(replyToId)) return acknowledge({ ok: false, error: 'Invalid reply message ID.' });
        const result = await createConversationMessage({ MessageModel, conversation, senderId: userId, text, clientMessageId, replyToId, media });
        if (result.created) {
          conversation.updatedAt = result.message.createdAt || new Date();
          await conversation.save();
          io.to(conversationRoom(conversationId)).emit('message:new', messagePayload(result.message));
          notifyOfflineConversationMembers({
            UserModel, conversation, message: result.message, senderId: userId,
            isUserOnline: (recipientId) => socketsByUser.has(String(recipientId)),
          });
          for (const participant of conversation.participants) {
            const participantId = String(participant._id || participant);
            if (participantId === userId) continue;
            const unreadCount = await MessageModel.countDocuments({ conversation: conversationId, sender: { $ne: participantId }, readBy: { $ne: participantId } });
            io.to(userRoom(participantId)).emit('conversation:unread', { conversationId, unreadCount });
          }
        }
        return acknowledge({ ok: true, message: messagePayload(result.message), created: result.created });
      } catch (error) {
        return acknowledge({ ok: false, error: error.status === 409 ? error.message : 'Message could not be sent.' });
      }
    });

    socket.on('message:delivered', async (payload = {}, acknowledge = () => {}) => {
      const { conversationId, messageId } = payload;
      if (!mongoose.Types.ObjectId.isValid(conversationId) || !mongoose.Types.ObjectId.isValid(messageId)) {
        return acknowledge({ ok: false, error: 'Invalid conversation or message ID.' });
      }
      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) {
          return acknowledge({ ok: false, error: 'Conversation not found.' });
        }
        const message = await MessageModel.findOne({ _id: messageId, conversation: conversationId });
        if (!message || String(message.sender) === userId) return acknowledge({ ok: false, error: 'Message not found.' });
        await MessageModel.updateOne({ _id: messageId, conversation: conversationId }, { $addToSet: { deliveredTo: userId } });
        const updated = await MessageModel.findOne({ _id: messageId, conversation: conversationId });
        io.to(conversationRoom(conversationId)).emit('message:status', statusPayload(updated));
        return acknowledge({ ok: true });
      } catch {
        return acknowledge({ ok: false, error: 'Could not update delivery status.' });
      }
    });

    socket.on('messages:read', async (payload = {}, acknowledge = () => {}) => {
      const { conversationId, messageIds } = payload;
      if (!mongoose.Types.ObjectId.isValid(conversationId) || !Array.isArray(messageIds)
        || messageIds.length > 100 || messageIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        return acknowledge({ ok: false, error: 'Invalid read-status request.' });
      }
      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) {
          return acknowledge({ ok: false, error: 'Conversation not found.' });
        }
        if (messageIds.length === 0) return acknowledge({ ok: true });
        const filter = { _id: { $in: messageIds }, conversation: conversationId, sender: { $ne: userId } };
        await MessageModel.updateMany(filter, { $addToSet: { deliveredTo: userId, readBy: userId } });
        const updated = await MessageModel.find(filter).select('_id conversation deliveredTo readBy');
        updated.forEach((message) => io.to(conversationRoom(conversationId)).emit('message:status', statusPayload(message)));
        return acknowledge({ ok: true });
      } catch {
        return acknowledge({ ok: false, error: 'Could not update read status.' });
      }
    });

    socket.on('conversation:read', async (payload = {}, acknowledge = () => {}) => {
      const { conversationId } = payload;
      if (!mongoose.Types.ObjectId.isValid(conversationId)) return acknowledge({ ok: false, error: 'Invalid conversation ID.' });
      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) return acknowledge({ ok: false, error: 'Conversation not found.' });
        const filter = { conversation: conversationId, sender: { $ne: userId }, readBy: { $ne: userId } };
        await MessageModel.updateMany(filter, { $addToSet: { deliveredTo: userId, readBy: userId } });
        const updated = await MessageModel.find({ conversation: conversationId, sender: { $ne: userId }, readBy: userId }).select('_id conversation deliveredTo readBy');
        updated.forEach((message) => io.to(conversationRoom(conversationId)).emit('message:status', statusPayload(message)));
        io.to(userRoom(userId)).emit('conversation:unread', { conversationId, unreadCount: 0 });
        return acknowledge({ ok: true, markedRead: updated.length });
      } catch { return acknowledge({ ok: false, error: 'Could not mark conversation as read.' }); }
    });

    socket.on('message:react', async (payload = {}, acknowledge = () => {}) => {
      const { conversationId, messageId, emoji } = payload;
      if (!mongoose.Types.ObjectId.isValid(conversationId) || !mongoose.Types.ObjectId.isValid(messageId) || !reactionEmojis.has(emoji)) return acknowledge({ ok: false, error: 'Invalid reaction request.' });
      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) return acknowledge({ ok: false, error: 'Conversation not found.' });
        const message = await MessageModel.findOne({ _id: messageId, conversation: conversationId });
        if (!message) return acknowledge({ ok: false, error: 'Message not found.' });
        const existingIndex = message.reactions.findIndex((reaction) => String(reaction.user?._id || reaction.user) === userId);
        if (existingIndex >= 0 && message.reactions[existingIndex].emoji === emoji) message.reactions.splice(existingIndex, 1);
        else if (existingIndex >= 0) message.reactions[existingIndex].emoji = emoji;
        else message.reactions.push({ user: userId, emoji });
        await message.save();
        const update = { conversationId, messageId, reactions: message.reactions.map((reaction) => ({ userId: String(reaction.user?._id || reaction.user), emoji: reaction.emoji })) };
        io.to(conversationRoom(conversationId)).emit('message:reaction', update);
        return acknowledge({ ok: true, ...update });
      } catch { return acknowledge({ ok: false, error: 'Could not update reaction.' }); }
    });

    socket.on('message:delete', async (payload = {}, acknowledge = () => {}) => {
      const { conversationId, messageId } = payload;
      if (!mongoose.Types.ObjectId.isValid(conversationId) || !mongoose.Types.ObjectId.isValid(messageId)) return acknowledge({ ok: false, error: 'Invalid message ID.' });
      try {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === userId)) return acknowledge({ ok: false, error: 'Conversation not found.' });
        const result = await MessageModel.deleteOne({ _id: messageId, conversation: conversationId, sender: userId });
        if (!result.deletedCount) return acknowledge({ ok: false, error: 'Only the sender can delete this message.' });
        io.to(conversationRoom(conversationId)).emit('message:deleted', { conversationId, messageId });
        return acknowledge({ ok: true });
      } catch { return acknowledge({ ok: false, error: 'Could not delete message.' }); }
    });

    async function updateTyping(payload, typing) {
      const conversationId = String(payload?.conversationId || '');
      if (!socket.data.joinedConversations.has(conversationId)) return;
      socket.to(conversationRoom(conversationId)).emit('typing:update', { conversationId, userId, typing });
    }
    socket.on('typing:start', (payload = {}) => updateTyping(payload, true));
    socket.on('typing:stop', (payload = {}) => updateTyping(payload, false));

    socket.on('disconnect', () => {
      const currentSockets = socketsByUser.get(userId);
      if (currentSockets) {
        currentSockets.delete(socket.id);
        if (currentSockets.size === 0) {
          socketsByUser.delete(userId);
          UserModel.updateOne?.({ _id: userId }, { $set: { lastSeenAt: new Date() } })?.catch?.(() => {});
        }
      }
      socket.data.joinedConversations.forEach((conversationId) => {
        const membership = trackRoomMembership(userId, conversationId, -1);
        if (membership.isOfflineInRoom) {
          socket.to(conversationRoom(conversationId)).emit('presence:update', { conversationId, userId, online: false, lastSeenAt: new Date() });
        }
      });
    });
  });

  return { socketsByUser, removeFromConversation, isUserOnline: (userId) => socketsByUser.has(String(userId)) };
}

module.exports = { createSocketHandlers, conversationRoom, userRoom };
