const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const Match = require('../models/Match');
const Team = require('../models/Team');
const Player = require('../models/Player');
const requireAdmin = require('../middleware/adminAuth');

const router = express.Router();
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

router.post('/login', loginLimit, async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const expectedUser = process.env.ADMIN_USERNAME || 'admin';
    const expectedPassword = process.env.ADMIN_PASSWORD;
    const passwordOk = process.env.ADMIN_PASSWORD_HASH
      ? await bcrypt.compare(password || '', process.env.ADMIN_PASSWORD_HASH)
      : Boolean(expectedPassword) && password === expectedPassword;
    if (username !== expectedUser || !passwordOk) return res.status(401).json({ message: 'بيانات الدخول غير صحيحة.' });
    const token = jwt.sign({ role: 'admin', username: expectedUser }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
    res.json({ token, tokenType: 'Bearer', expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  } catch (error) { next(error); }
});

router.put('/match/:id', requireAdmin, async (req, res, next) => {
  try {
    const match = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ message: 'المباراة غير موجودة.' });
    const fields = ['team1Score', 'team2Score', 'team1Penalties', 'team2Penalties', 'matchDate', 'venue', 'status'];
    for (const key of fields) if (has(req.body, key)) match[key] = req.body[key];
    if (match.team1Score !== null && match.team2Score !== null) {
      if (!match.team1Id || !match.team2Id) return res.status(400).json({ message: 'لا يمكن تسجيل النتيجة قبل تحديد الفريقين.' });
      match.status = 'completed';
      if (match.round === 'Preliminary' && match.tieId) {
        const otherLeg = await Match.findOne({ _id: { $ne: match._id }, tieId: match.tieId });
        if (!otherLeg || otherLeg.team1Score === null || otherLeg.team2Score === null) {
          // One leg alone does not decide a two-leg tie.
          match.winnerId = null;
        } else {
          const totals = new Map();
          for (const leg of [otherLeg, match]) {
            totals.set(String(leg.team1Id), (totals.get(String(leg.team1Id)) || 0) + leg.team1Score);
            totals.set(String(leg.team2Id), (totals.get(String(leg.team2Id)) || 0) + leg.team2Score);
          }
          const ids = [...totals.keys()];
          const total1 = totals.get(ids[0]);
          const total2 = totals.get(ids[1]);
          if (total1 === total2) {
            if (match.team1Penalties === null || match.team2Penalties === null || match.team1Penalties === match.team2Penalties) {
              return res.status(400).json({ message: 'تعادل مجموع المباراتين: أدخل نتيجتي الترجيح في المباراة الحاسمة، ويجب ألا تتعادلا.' });
            }
            const currentTeam1Won = match.team1Penalties > match.team2Penalties;
            match.winnerId = currentTeam1Won ? match.team1Id : match.team2Id;
          } else {
            match.winnerId = total1 > total2 ? ids[0] : ids[1];
          }
        }
      } else if (match.team1Score > match.team2Score) match.winnerId = match.team1Id;
      else if (match.team2Score > match.team1Score) match.winnerId = match.team2Id;
      else {
        if (match.team1Penalties === null || match.team2Penalties === null || match.team1Penalties === match.team2Penalties) {
          return res.status(400).json({ message: 'عند التعادل أدخل نتيجتي الترجيح، ويجب ألا تتعادلا.' });
        }
        match.winnerId = match.team1Penalties > match.team2Penalties ? match.team1Id : match.team2Id;
      }
    } else {
      match.winnerId = null;
      if (!has(req.body, 'status')) match.status = 'scheduled';
    }
    await match.save();
    if (match.winnerId && match.bracketSlot) {
      const progression = {
        Preliminary: { round: 'Quarter', slot: match.bracketSlot, field: 'team1Id' },
        Quarter: { round: 'Semi', slot: Math.ceil(match.bracketSlot / 2), field: match.bracketSlot % 2 ? 'team1Id' : 'team2Id' },
        Semi: { round: 'Final', slot: 1, field: match.bracketSlot === 1 ? 'team1Id' : 'team2Id' }
      }[match.round];
      if (progression) await Match.findOneAndUpdate(
        { round: progression.round, bracketSlot: progression.slot, legType: 'Single Match' },
        { $set: { [progression.field]: match.winnerId }, $setOnInsert: { round: progression.round, bracketSlot: progression.slot, legType: 'Single Match' } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }
    res.json({ match });
  } catch (error) { next(error); }
});

router.post('/matches', requireAdmin, async (req, res, next) => {
  try {
    const { round, team1Id, team2Id } = req.body;
    if (!round || (round === 'Preliminary' && (!team1Id || !team2Id)) || (team1Id && team2Id && team1Id === team2Id)) return res.status(400).json({ message: 'اختر دوراً صالحاً، وأدخل فريقين مختلفين لمباراة التمهيدي.' });
    const payload = { ...req.body, team1Id: team1Id || null, team2Id: team2Id || null };
    const match = await Match.create(payload);
    res.status(201).json({ match });
  } catch (error) { next(error); }
});

router.post('/teams', requireAdmin, async (req, res, next) => {
  try { const team = await Team.create(req.body); res.status(201).json({ team }); }
  catch (error) { next(error); }
});
router.put('/teams/:id', requireAdmin, async (req, res, next) => {
  try {
    const team = await Team.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!team) return res.status(404).json({ message: 'الفريق غير موجود.' });
    res.json({ team });
  } catch (error) { next(error); }
});
router.delete('/teams/:id', requireAdmin, async (req, res, next) => {
  try {
    const team = await Team.findByIdAndDelete(req.params.id);
    if (!team) return res.status(404).json({ message: 'الفريق غير موجود.' });
    await Player.deleteMany({ teamId: team._id });
    await Match.updateMany({ $or: [{ team1Id: team._id }, { team2Id: team._id }] }, { $set: { winnerId: null } });
    res.json({ message: 'تم حذف الفريق ولاعبيه.' });
  } catch (error) { next(error); }
});
router.post('/players', requireAdmin, async (req, res, next) => {
  try {
    const player = await Player.create(req.body);
    await Team.findByIdAndUpdate(player.teamId, { $addToSet: { players: player._id } });
    res.status(201).json({ player });
  } catch (error) { next(error); }
});
router.put('/players/:id', requireAdmin, async (req, res, next) => {
  try {
    const player = await Player.findById(req.params.id);
    if (!player) return res.status(404).json({ message: 'اللاعب غير موجود.' });
    const oldTeamId = player.teamId;
    Object.assign(player, req.body);
    await player.save();
    if (String(oldTeamId) !== String(player.teamId)) {
      await Team.findByIdAndUpdate(oldTeamId, { $pull: { players: player._id } });
      await Team.findByIdAndUpdate(player.teamId, { $addToSet: { players: player._id } });
    }
    res.json({ player });
  } catch (error) { next(error); }
});
router.delete('/players/:id', requireAdmin, async (req, res, next) => {
  try {
    const player = await Player.findByIdAndDelete(req.params.id);
    if (!player) return res.status(404).json({ message: 'اللاعب غير موجود.' });
    await Team.findByIdAndUpdate(player.teamId, { $pull: { players: player._id } });
    res.json({ message: 'تم حذف اللاعب.' });
  } catch (error) { next(error); }
});

module.exports = router;
