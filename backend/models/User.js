const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true },
  passwordHash: { type: String, select: false },
  googleId: { type: String, unique: true, sparse: true },
  avatarUrl: { type: String, trim: true, default: '' },
  bio: { type: String, trim: true, maxlength: 280, default: '' },
  blockedUsers: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  pushTokens: { type: [String], default: [] },
  lastSeenAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
