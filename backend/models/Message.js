const mongoose = require('mongoose');

const mediaSchema = new mongoose.Schema({
  kind: { type: String, enum: ['image', 'document'], required: true },
  url: { type: String, trim: true, required: true },
  publicId: { type: String, trim: true, required: true },
  filename: { type: String, trim: true, maxlength: 255, required: true },
  mimeType: { type: String, trim: true, maxlength: 100, required: true },
  size: { type: Number, min: 1, max: 10 * 1024 * 1024, required: true },
  format: { type: String, trim: true, maxlength: 20 },
}, { _id: false });

const messageSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  clientMessageId: { type: String, trim: true, maxlength: 128 },
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  text: { type: String, trim: true, maxlength: 5000, default: '' },
  media: { type: mediaSchema, default: undefined },
  deliveredTo: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  readBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  reactions: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, required: true, enum: ['❤️', '😂', '👍', '😮', '😢', '🔥'] },
  }],
}, { timestamps: true });

messageSchema.index({ conversation: 1, createdAt: 1 });
messageSchema.index({ sender: 1, clientMessageId: 1 }, {
  unique: true,
  partialFilterExpression: { clientMessageId: { $type: 'string' } },
});

module.exports = mongoose.models.Message || mongoose.model('Message', messageSchema);
