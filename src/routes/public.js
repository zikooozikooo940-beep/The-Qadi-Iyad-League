const express = require('express');
const Team = require('../models/Team');
const Match = require('../models/Match');

const router = express.Router();

router.get('/teams', async (_req, res, next) => {
  try {
    const teams = await Team.find().populate({ path: 'players', options: { sort: { name: 1 } } }).sort({ name: 1 }).lean();
    res.json({ teams });
  } catch (error) { next(error); }
});

router.get('/matches', async (_req, res, next) => {
  try {
    const matches = await Match.find().populate('team1Id team2Id winnerId', 'name logoUrl slug').sort({ round: 1, bracketSlot: 1, legType: 1, matchDate: 1 }).lean();
    const rounds = ['Preliminary', 'Quarter', 'Semi', 'Final'];
    const grouped = Object.fromEntries(rounds.map(round => [round, matches.filter(match => match.round === round)]));
    res.json({ matches, rounds: grouped });
  } catch (error) { next(error); }
});

router.get('/stats', async (_req, res, next) => {
  try {
    const [teams, players, matches, scorers] = await Promise.all([
      Team.countDocuments(), Player.countDocuments(), Match.countDocuments(),
      require('../models/Player').find({ goals: { $gt: 0 } }).populate('teamId', 'name').sort({ goals: -1, name: 1 }).limit(10).lean()
    ]);
    res.json({ teams, players, matches, topScorers: scorers });
  } catch (error) { next(error); }
});

module.exports = router;
