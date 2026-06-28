const express = require('express');
const { auth, authorize } = require('../middleware/auth');
const User = require('../models/User');

const router = express.Router();

// GET /api/users/me - current user profile (dup of /auth/me but kept for structure)
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: { user: user.fullProfile } });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/users - list users (admin only, minimal placeholder)
router.get('/', auth, authorize('admin'), async (_req, res) => {
  try {
    const users = await User.find().limit(20).select('-password');
    res.json({ success: true, data: { users } });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
