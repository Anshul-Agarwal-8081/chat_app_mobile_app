const { Types } = require('mongoose');

function messagePayload(message) {
  return {
    id: String(message._id),
    conversationId: String(message.conversation),
    senderId: String(message.sender),
    recipientId: message.recipient ? String(message.recipient) : null,
    clientMessageId: message.clientMessageId || null,
    replyToId: message.replyTo ? String(message.replyTo._id || message.replyTo) : null,
    replyToText: message.replyTo && typeof message.replyTo === 'object' ? message.replyTo.text : null,
    text: message.text,
    createdAt: message.createdAt,
    deliveredTo: (message.deliveredTo || []).map(String),
    readBy: (message.readBy || []).map(String),
    reactions: (message.reactions || []).map((reaction) => ({ userId: String(reaction.user?._id || reaction.user), emoji: reaction.emoji })),
  };
}

function conflictError() {
  const error = new Error('This message ID was already used for different content.');
  error.status = 409;
  return error;
}

async function createConversationMessage({ MessageModel, conversation, senderId, text, clientMessageId, replyToId }) {
  if (clientMessageId) {
    const existing = await MessageModel.findOne({ sender: senderId, clientMessageId });
    if (existing) {
      if (String(existing.conversation) !== String(conversation._id) || existing.text !== text) throw conflictError();
      return { message: existing, created: false };
    }
  }

  const recipient = conversation.type === 'private'
    ? conversation.participants.find((participant) => String(participant._id || participant) !== String(senderId))
    : null;
  let replyTo = null;
  if (replyToId) {
    replyTo = await MessageModel.findOne({ _id: replyToId, conversation: conversation._id });
    if (!replyTo) {
      const error = new Error('Reply message was not found in this conversation.');
      error.status = 400;
      throw error;
    }
  }
  try {
    const message = await MessageModel.create({
      conversation: conversation._id,
      sender: senderId,
      recipient: recipient || null,
      ...(clientMessageId ? { clientMessageId } : {}),
      ...(replyTo ? { replyTo: replyTo._id } : {}),
      text,
      deliveredTo: [senderId],
      readBy: [senderId],
    });
    return { message, created: true };
  } catch (error) {
    if (error.code !== 11000 || !clientMessageId) throw error;
    const existing = await MessageModel.findOne({ sender: senderId, clientMessageId });
    if (!existing || String(existing.conversation) !== String(conversation._id) || existing.text !== text) throw conflictError();
    return { message: existing, created: false };
  }
}

function validClientMessageId(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128 && /^[A-Za-z0-9_-]+$/.test(value);
}

function validObjectId(value) {
  return Types.ObjectId.isValid(value);
}

module.exports = { createConversationMessage, messagePayload, validClientMessageId, validObjectId };
