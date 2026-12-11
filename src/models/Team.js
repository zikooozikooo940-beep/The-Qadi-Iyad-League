const mongoose = require('mongoose');

const teamSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  slug: { type: String, required: true, trim: true, unique: true },
  logoUrl: { type: String, default: '' },
  players: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }],
  isPlaceholder: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Team', teamSchema);
