const mongoose = require('mongoose');

const matchSchema = new mongoose.Schema({
  round: { type: String, enum: ['Preliminary', 'Quarter', 'Semi', 'Final'], required: true, index: true },
  legType: { type: String, enum: ['1st Leg', '2nd Leg', 'Single Match'], default: 'Single Match' },
  tieId: { type: String, default: null, index: true },
  bracketSlot: { type: Number, min: 1 },
  team1Id: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  team2Id: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  team1Score: { type: Number, min: 0, default: null },
  team2Score: { type: Number, min: 0, default: null },
  team1Penalties: { type: Number, min: 0, default: null },
  team2Penalties: { type: Number, min: 0, default: null },
  winnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  status: { type: String, enum: ['scheduled', 'live', 'completed'], default: 'scheduled', index: true },
  matchDate: { type: Date, default: null },
  venue: { type: String, trim: true, default: '' }
}, { timestamps: true });

matchSchema.index({ round: 1, bracketSlot: 1, legType: 1 }, { unique: true, partialFilterExpression: { bracketSlot: { $exists: true } } });
module.exports = mongoose.model('Match', matchSchema);
