const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  clientMessageId: { type: String, trim: true, maxlength: 128 },
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  text: { type: String, required: true, trim: true, maxlength: 5000 },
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
