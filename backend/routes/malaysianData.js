const express = require('express');
const axios = require('axios');
const { auth } = require('../middleware/auth');

const router = express.Router();

// Simple placeholder endpoints to avoid server import errors and demo structure

// GET /api/malaysian-data/amenities?state=Selangor&district=Petaling
router.get('/amenities', async (req, res) => {
  const { state = 'Selangor', district } = req.query;
  // Placeholder static response (replace with data.gov.my when ready)
  return res.json({
    success: true,
    data: {
      state,
      district: district || 'N/A',
      electricityAccess: 98.5,
      pipedWaterAccess: 96.2,
      internetAccess: 88.3
    }
  });
});

// GET /api/malaysian-data/nearby-poi?lat=3.0738&lng=101.5183&type=lrt
router.get('/nearby-poi', async (req, res) => {
  const { lat, lng, type = 'lrt' } = req.query;
  // Placeholder static response (replace with MapIT/API when ready)
  return res.json({
    success: true,
    data: {
      query: { lat, lng, type },
      pois: [
        { name: 'Nearest LRT Station', distance: 750, walkingTime: 10 },
        { name: 'Nearest Clinic', distance: 500, walkingTime: 7 }
      ]
    }
  });
});

module.exports = router;
