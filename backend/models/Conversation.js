const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
  type: { type: String, enum: ['private', 'group'], default: 'private', required: true },
  title: { type: String, trim: true, maxlength: 100, default: '' },
  privateKey: { type: String, select: false },
  participants: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    required: true,
    validate: {
      validator(participants) {
        return this.type === 'private' ? participants.length === 2 : participants.length >= 2;
      },
      message: 'Private conversations need two participants; groups need at least two.',
    },
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  admins: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
}, { timestamps: true });

conversationSchema.index({ participants: 1, updatedAt: -1 });
conversationSchema.index({ privateKey: 1 }, {
  unique: true,
  partialFilterExpression: { type: 'private', privateKey: { $type: 'string' } },
});

module.exports = mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
