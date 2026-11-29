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
    media: message.media ? {
      kind: message.media.kind,
      url: message.media.url,
      publicId: message.media.publicId,
      filename: message.media.filename,
      mimeType: message.media.mimeType,
      size: message.media.size,
      format: message.media.format || '',
    } : null,
    createdAt: message.createdAt,
    deliveredTo: (message.deliveredTo || []).map(String),
    readBy: (message.readBy || []).map(String),
    reactions: (message.reactions || []).map((reaction) => ({ userId: String(reaction.user?._id || reaction.user), emoji: reaction.emoji })),
  };
}

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const documentTypes = new Set([
  'application/pdf', 'text/plain', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

function validMediaAttachment(media) {
  if (!media || typeof media !== 'object' || !['image', 'document'].includes(media.kind)) return false;
  if (typeof media.url !== 'string' || typeof media.publicId !== 'string' || typeof media.filename !== 'string') return false;
  if (media.publicId.length > 250 || media.filename.length > 255 || !Number.isInteger(media.size) || media.size < 1 || media.size > 10 * 1024 * 1024) return false;
  const acceptedTypes = media.kind === 'image' ? imageTypes : documentTypes;
  if (!acceptedTypes.has(media.mimeType)) return false;
  try {
    const url = new URL(media.url);
    if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') return false;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    if (cloudName && !url.pathname.startsWith(`/${cloudName}/`)) return false;
  } catch { return false; }
  return true;
}

function conflictError() {
  const error = new Error('This message ID was already used for different content.');
  error.status = 409;
  return error;
}

async function createConversationMessage({ MessageModel, conversation, senderId, text, clientMessageId, replyToId, media }) {
  if (clientMessageId) {
    const existing = await MessageModel.findOne({ sender: senderId, clientMessageId });
    if (existing) {
      if (String(existing.conversation) !== String(conversation._id) || existing.text !== text || String(existing.media?.publicId || '') !== String(media?.publicId || '')) throw conflictError();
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
      ...(media ? { media } : {}),
      text,
      deliveredTo: [senderId],
      readBy: [senderId],
    });
    return { message, created: true };
  } catch (error) {
    if (error.code !== 11000 || !clientMessageId) throw error;
    const existing = await MessageModel.findOne({ sender: senderId, clientMessageId });
    if (!existing || String(existing.conversation) !== String(conversation._id) || existing.text !== text || String(existing.media?.publicId || '') !== String(media?.publicId || '')) throw conflictError();
    return { message: existing, created: false };
  }
}

function validClientMessageId(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128 && /^[A-Za-z0-9_-]+$/.test(value);
}

function validObjectId(value) {
  return Types.ObjectId.isValid(value);
}

module.exports = { createConversationMessage, messagePayload, validClientMessageId, validMediaAttachment, validObjectId };
