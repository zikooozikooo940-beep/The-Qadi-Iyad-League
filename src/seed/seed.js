require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Team = require('../models/Team');
const Player = require('../models/Player');
const data = require('./data');

async function seed({ connect = true } = {}) {
  if (connect) await connectDB();
  // Re-running the seed is safe: team/player IDs stay stable and edits to logos remain intact.
  for (const entry of data) {
    const team = await Team.findOneAndUpdate(
      { slug: entry.slug },
      { $setOnInsert: { name: entry.name, slug: entry.slug, logoUrl: '', isPlaceholder: false } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    for (const name of entry.players) {
      await Player.findOneAndUpdate({ teamId: team._id, name }, { $setOnInsert: { teamId: team._id, name } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    }
    const players = await Player.find({ teamId: team._id }).select('_id');
    team.players = players.map(player => player._id);
    await team.save();
  }
  console.log(`Seeded ${data.length} teams and ${data.reduce((sum, team) => sum + team.players.length, 0)} players.`);
}

if (require.main === module) {
  seed().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
}

module.exports = seed;
