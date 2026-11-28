const mongoose = require('mongoose');

const googleLoginCodeSchema = new mongoose.Schema({
  codeHash: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  codeChallenge: { type: String, required: true },
  clientState: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

module.exports = mongoose.models.GoogleLoginCode || mongoose.model('GoogleLoginCode', googleLoginCodeSchema);
