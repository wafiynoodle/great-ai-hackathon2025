const express = require('express');
const { auth, authorize } = require('../middleware/auth');
const Interaction = require('../models/Interaction');

const router = express.Router();

// GET /api/analytics/summary - simple analytics overview (placeholder)
router.get('/summary', auth, authorize('agent', 'developer', 'admin'), async (req, res) => {
  try {
    const days = parseInt(req.query.days || '30', 10);
    const trending = await Interaction.getTrendingProperties(5, days);
    res.json({ success: true, data: { trending, days } });
  } catch (e) {
    console.error('Analytics summary error:', e);
    res.status(500).json({ success: false, message: 'Server error while fetching analytics' });
  }
});

module.exports = router;
