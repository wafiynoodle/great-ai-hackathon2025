const express = require('express');
const axios = require('axios');
const Property = require('../models/Property');
const User = require('../models/User');
const Interaction = require('../models/Interaction');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/recommendations/properties
// @desc    Get personalized property recommendations for user
// @access  Private
router.get('/properties', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const limit = parseInt(req.query.limit) || 10;

    // Get user preferences and behavior data
    const userPreferences = {
      propertyTypes: user.preferences.propertyTypes || [],
      budgetRange: user.preferences.budgetRange || {},
      preferredLocations: user.preferences.preferredLocations || [],
      amenities: user.preferences.amenities || [],
      nearbyFacilities: user.preferences.nearbyFacilities || [],
      bedroomCount: user.preferences.bedroomCount || {},
      bathroomCount: user.preferences.bathroomCount || {}
    };

    // Build base filter from user preferences
    const filter = { status: 'active' };

    // Property type filter
    if (userPreferences.propertyTypes.length > 0) {
      filter.propertyType = { $in: userPreferences.propertyTypes };
    }

    // Budget filter
    if (userPreferences.budgetRange.min || userPreferences.budgetRange.max) {
      filter['price.amount'] = {};
      if (userPreferences.budgetRange.min) {
        filter['price.amount'].$gte = userPreferences.budgetRange.min;
      }
      if (userPreferences.budgetRange.max) {
        filter['price.amount'].$lte = userPreferences.budgetRange.max;
      }
    }

    // Location filter
    if (userPreferences.preferredLocations.length > 0) {
      const locationConditions = userPreferences.preferredLocations.map(loc => {
        const condition = {};
        if (loc.city) condition['location.city'] = new RegExp(loc.city, 'i');
        if (loc.state) condition['location.state'] = new RegExp(loc.state, 'i');
        if (loc.district) condition['location.district'] = new RegExp(loc.district, 'i');
        return condition;
      });
      filter.$or = locationConditions;
    }

    // Amenities filter (properties that have at least some preferred amenities)
    if (userPreferences.amenities.length > 0) {
      filter.amenities = { $in: userPreferences.amenities };
    }

    // Nearby facilities filter
    if (userPreferences.nearbyFacilities.length > 0) {
      filter['nearbyFacilities.type'] = { $in: userPreferences.nearbyFacilities };
    }

    // Bedroom/bathroom filters
    if (userPreferences.bedroomCount.min) {
      filter['details.bedrooms'] = { $gte: userPreferences.bedroomCount.min };
    }
    if (userPreferences.bedroomCount.max) {
      filter['details.bedrooms'] = { 
        ...filter['details.bedrooms'], 
        $lte: userPreferences.bedroomCount.max 
      };
    }

    if (userPreferences.bathroomCount.min) {
      filter['details.bathrooms'] = { $gte: userPreferences.bathroomCount.min };
    }
    if (userPreferences.bathroomCount.max) {
      filter['details.bathrooms'] = { 
        ...filter['details.bathrooms'], 
        $lte: userPreferences.bathroomCount.max 
      };
    }

    // Get user's viewed and saved properties for collaborative filtering
    const viewedPropertyIds = user.behaviorData.viewedProperties.map(vp => vp.propertyId);
    const savedPropertyIds = user.behaviorData.savedProperties.map(sp => sp.propertyId);

    // Exclude already viewed properties from recommendations
    if (viewedPropertyIds.length > 0) {
      filter._id = { $nin: viewedPropertyIds };
    }

    // Get initial property matches
    let properties = await Property.find(filter)
      .populate('listedBy', 'name email phone business')
      .sort({ 'aiFeatures.recommendationScore': -1, featured: -1, createdAt: -1 })
      .limit(limit * 2) // Get more to apply additional filtering
      .lean();

    // Apply ML-based scoring if ML service is available
    try {
      const mlServiceUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';
      const mlResponse = await axios.post(`${mlServiceUrl}/recommend`, {
        user_id: req.user.id,
        user_preferences: userPreferences,
        user_behavior: {
          viewed_properties: viewedPropertyIds,
          saved_properties: savedPropertyIds,
          search_history: user.behaviorData.searchHistory || []
        },
        properties: properties.map(p => ({
          id: p._id,
          property_type: p.propertyType,
          price: p.price.amount,
          location: p.location,
          details: p.details,
          amenities: p.amenities,
          nearby_facilities: p.nearbyFacilities,
          ai_features: p.aiFeatures
        }))
      }, {
        timeout: 5000 // 5 second timeout
      });

      if (mlResponse.data && mlResponse.data.recommendations) {
        // Sort properties based on ML recommendations
        const mlScores = mlResponse.data.recommendations;
        properties = properties.map(property => ({
          ...property,
          mlScore: mlScores[property._id.toString()] || 0
        })).sort((a, b) => b.mlScore - a.mlScore);
      }
    } catch (mlError) {
      console.log('ML service not available, using rule-based recommendations:', mlError.message);
      
      // Fallback to rule-based scoring
      properties = properties.map(property => ({
        ...property,
        mlScore: calculateRuleBasedScore(property, userPreferences, user.behaviorData)
      })).sort((a, b) => b.mlScore - a.mlScore);
    }

    // Take only the requested number of properties
    properties = properties.slice(0, limit);

    // Calculate recommendation reasons
    const propertiesWithReasons = properties.map(property => ({
      ...property,
      recommendationReasons: generateRecommendationReasons(property, userPreferences)
    }));

    res.json({
      success: true,
      data: {
        properties: propertiesWithReasons,
        userPreferences,
        totalRecommendations: propertiesWithReasons.length
      }
    });

  } catch (error) {
    console.error('Get recommendations error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while getting recommendations'
    });
  }
});

// @route   GET /api/recommendations/similar/:propertyId
// @desc    Get similar properties to a specific property
// @access  Public
router.get('/similar/:propertyId', async (req, res) => {
  try {
    const { propertyId } = req.params;
    const limit = parseInt(req.query.limit) || 5;

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      });
    }

    // Find similar properties using the model method
    const similarProperties = await Property.findSimilar(propertyId, limit);

    res.json({
      success: true,
      data: {
        properties: similarProperties,
        basedOn: {
          propertyType: property.propertyType,
          location: property.location.city,
          priceRange: {
            min: Math.round(property.price.amount * 0.8),
            max: Math.round(property.price.amount * 1.2)
          }
        }
      }
    });

  } catch (error) {
    console.error('Get similar properties error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while getting similar properties'
    });
  }
});

// @route   POST /api/recommendations/feedback
// @desc    Record user feedback on recommendations
// @access  Private
router.post('/feedback', auth, async (req, res) => {
  try {
    const { propertyId, feedback, rating } = req.body;

    if (!propertyId || !feedback) {
      return res.status(400).json({
        success: false,
        message: 'Property ID and feedback are required'
      });
    }

    // Record feedback interaction
    const interaction = new Interaction({
      user: req.user.id,
      property: propertyId,
      type: 'feedback',
      details: {
        comment: feedback,
        rating: rating || null
      }
    });

    await interaction.save();

    // Update user's lead score based on engagement
    const user = await User.findById(req.user.id);
    if (user.leadScore.factors.engagementLevel < 80) {
      user.leadScore.factors.engagementLevel += 5;
      user.updateLeadScore();
      await user.save();
    }

    res.json({
      success: true,
      message: 'Feedback recorded successfully'
    });

  } catch (error) {
    console.error('Record feedback error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while recording feedback'
    });
  }
});

// Helper function to calculate rule-based recommendation score
function calculateRuleBasedScore(property, userPreferences, userBehavior) {
  let score = 0;

  // Property type match
  if (userPreferences.propertyTypes.includes(property.propertyType)) {
    score += 20;
  }

  // Budget match
  if (userPreferences.budgetRange.min && userPreferences.budgetRange.max) {
    const priceInRange = property.price.amount >= userPreferences.budgetRange.min && 
                        property.price.amount <= userPreferences.budgetRange.max;
    if (priceInRange) {
      score += 25;
    } else {
      // Penalty for being out of budget
      const deviation = Math.min(
        Math.abs(property.price.amount - userPreferences.budgetRange.min),
        Math.abs(property.price.amount - userPreferences.budgetRange.max)
      ) / userPreferences.budgetRange.max;
      score -= Math.min(20, deviation * 20);
    }
  }

  // Location match
  const locationMatch = userPreferences.preferredLocations.some(loc => {
    return (!loc.city || property.location.city.toLowerCase().includes(loc.city.toLowerCase())) &&
           (!loc.state || property.location.state.toLowerCase().includes(loc.state.toLowerCase()));
  });
  if (locationMatch) {
    score += 15;
  }

  // Amenities match
  const amenityMatches = property.amenities.filter(amenity => 
    userPreferences.amenities.includes(amenity)
  ).length;
  score += Math.min(15, amenityMatches * 3);

  // Nearby facilities match
  const facilityMatches = property.nearbyFacilities.filter(facility => 
    userPreferences.nearbyFacilities.includes(facility.type)
  ).length;
  score += Math.min(10, facilityMatches * 2);

  // Property quality score
  score += (property.aiFeatures.recommendationScore || 0) * 0.15;

  // Recency bonus
  const daysOld = (Date.now() - new Date(property.createdAt)) / (1000 * 60 * 60 * 24);
  if (daysOld < 7) {
    score += 5;
  }

  return Math.max(0, Math.min(100, score));
}

// Helper function to generate recommendation reasons
function generateRecommendationReasons(property, userPreferences) {
  const reasons = [];

  // Property type match
  if (userPreferences.propertyTypes.includes(property.propertyType)) {
    reasons.push(`Matches your preferred property type: ${property.propertyType}`);
  }

  // Budget match
  if (userPreferences.budgetRange.min && userPreferences.budgetRange.max) {
    const priceInRange = property.price.amount >= userPreferences.budgetRange.min && 
                        property.price.amount <= userPreferences.budgetRange.max;
    if (priceInRange) {
      reasons.push('Within your budget range');
    }
  }

  // Location match
  const locationMatch = userPreferences.preferredLocations.find(loc => {
    return (!loc.city || property.location.city.toLowerCase().includes(loc.city.toLowerCase())) &&
           (!loc.state || property.location.state.toLowerCase().includes(loc.state.toLowerCase()));
  });
  if (locationMatch) {
    reasons.push(`Located in your preferred area: ${property.location.city}`);
  }

  // Amenities match
  const amenityMatches = property.amenities.filter(amenity => 
    userPreferences.amenities.includes(amenity)
  );
  if (amenityMatches.length > 0) {
    reasons.push(`Has your preferred amenities: ${amenityMatches.slice(0, 3).join(', ')}`);
  }

  // Nearby facilities match
  const facilityMatches = property.nearbyFacilities.filter(facility => 
    userPreferences.nearbyFacilities.includes(facility.type)
  );
  if (facilityMatches.length > 0) {
    const facilityNames = facilityMatches.slice(0, 2).map(f => f.type).join(', ');
    reasons.push(`Near important facilities: ${facilityNames}`);
  }

  // High rating
  if (property.aiFeatures.recommendationScore >= 80) {
    reasons.push('Highly rated property');
  }

  // Recently listed
  const daysOld = (Date.now() - new Date(property.createdAt)) / (1000 * 60 * 60 * 24);
  if (daysOld < 7) {
    reasons.push('Recently listed');
  }

  return reasons.slice(0, 4); // Return top 4 reasons
}

module.exports = router;
