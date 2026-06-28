const express = require('express');
const { body, query, validationResult } = require('express-validator');
const Property = require('../models/Property');
const User = require('../models/User');
const Interaction = require('../models/Interaction');
const { auth, authorize, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/properties
// @desc    Get all properties with filtering and pagination
// @access  Public
router.get('/', [
  optionalAuth,
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50'),
  query('minPrice').optional().isNumeric().withMessage('Min price must be a number'),
  query('maxPrice').optional().isNumeric().withMessage('Max price must be a number'),
  query('bedrooms').optional().isInt({ min: 0 }).withMessage('Bedrooms must be a non-negative integer'),
  query('bathrooms').optional().isInt({ min: 0 }).withMessage('Bathrooms must be a non-negative integer'),
  query('propertyType').optional().isIn(['condo', 'apartment', 'landed', 'townhouse', 'bungalow', 'studio', 'penthouse', 'duplex']),
  query('listingType').optional().isIn(['sale', 'rent']),
  query('city').optional().isLength({ min: 1 }).withMessage('City cannot be empty'),
  query('state').optional().isLength({ min: 1 }).withMessage('State cannot be empty')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    // Pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const skip = (page - 1) * limit;

    // Build filter object
    const filter = { status: 'active' };

    // Price range filter
    if (req.query.minPrice || req.query.maxPrice) {
      filter['price.amount'] = {};
      if (req.query.minPrice) filter['price.amount'].$gte = parseFloat(req.query.minPrice);
      if (req.query.maxPrice) filter['price.amount'].$lte = parseFloat(req.query.maxPrice);
    }

    // Property details filters
    if (req.query.bedrooms) filter['details.bedrooms'] = parseInt(req.query.bedrooms);
    if (req.query.bathrooms) filter['details.bathrooms'] = parseInt(req.query.bathrooms);
    if (req.query.propertyType) filter.propertyType = req.query.propertyType;
    if (req.query.listingType) filter.listingType = req.query.listingType;

    // Location filters
    if (req.query.city) filter['location.city'] = new RegExp(req.query.city, 'i');
    if (req.query.state) filter['location.state'] = new RegExp(req.query.state, 'i');

    // Amenities filter
    if (req.query.amenities) {
      const amenitiesArray = req.query.amenities.split(',');
      filter.amenities = { $in: amenitiesArray };
    }

    // Nearby facilities filter
    if (req.query.nearbyFacilities) {
      const facilitiesArray = req.query.nearbyFacilities.split(',');
      filter['nearbyFacilities.type'] = { $in: facilitiesArray };
    }

    // Search query
    if (req.query.search) {
      filter.$text = { $search: req.query.search };
    }

    // Sort options
    let sort = {};
    switch (req.query.sort) {
      case 'price_asc':
        sort = { 'price.amount': 1 };
        break;
      case 'price_desc':
        sort = { 'price.amount': -1 };
        break;
      case 'newest':
        sort = { createdAt: -1 };
        break;
      case 'oldest':
        sort = { createdAt: 1 };
        break;
      case 'recommended':
        sort = { 'aiFeatures.recommendationScore': -1 };
        break;
      default:
        sort = { featured: -1, createdAt: -1 };
    }

    // Execute query
    const properties = await Property.find(filter)
      .populate('listedBy', 'name email phone business')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean();

    // Get total count for pagination
    const total = await Property.countDocuments(filter);

    // Calculate pagination info
    const totalPages = Math.ceil(total / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    res.json({
      success: true,
      data: {
        properties,
        pagination: {
          currentPage: page,
          totalPages,
          totalProperties: total,
          hasNextPage,
          hasPrevPage,
          limit
        }
      }
    });

  } catch (error) {
    console.error('Get properties error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching properties'
    });
  }
});

// @route   GET /api/properties/featured
// @desc    Get featured properties
// @access  Public
router.get('/featured', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 6;

    const properties = await Property.find({
      status: 'active',
      featured: true
    })
      .populate('listedBy', 'name email phone business')
      .sort({ 'aiFeatures.recommendationScore': -1, createdAt: -1 })
      .limit(limit)
      .lean();

    res.json({
      success: true,
      data: {
        properties
      }
    });

  } catch (error) {
    console.error('Get featured properties error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching featured properties'
    });
  }
});

// @route   GET /api/properties/trending
// @desc    Get trending properties based on interactions
// @access  Public
router.get('/trending', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 6;
    const days = parseInt(req.query.days) || 7;

    const trendingData = await Interaction.getTrendingProperties(limit, days);

    res.json({
      success: true,
      data: {
        properties: trendingData
      }
    });

  } catch (error) {
    console.error('Get trending properties error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching trending properties'
    });
  }
});

// @route   GET /api/properties/:id
// @desc    Get single property by ID
// @access  Public
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const property = await Property.findById(req.params.id)
      .populate('listedBy', 'name email phone business profile')
      .lean();

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      });
    }

    // Increment view count if user is authenticated
    if (req.user) {
      // Record interaction
      const interaction = new Interaction({
        user: req.user.id,
        property: property._id,
        type: 'view',
        details: {
          source: req.query.source || 'direct',
          deviceType: req.get('User-Agent')?.includes('Mobile') ? 'mobile' : 'desktop'
        }
      });
      await interaction.save();

      // Update property analytics
      await Property.findByIdAndUpdate(property._id, {
        $inc: { 'analytics.views': 1 },
        $set: { 'analytics.lastViewed': new Date() }
      });
    }

    // Get similar properties
    const similarProperties = await Property.findSimilar(property._id, 4);

    res.json({
      success: true,
      data: {
        property,
        similarProperties
      }
    });

  } catch (error) {
    console.error('Get property error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching property'
    });
  }
});

// @route   POST /api/properties
// @desc    Create new property listing
// @access  Private (Agents/Developers only)
router.post('/', [
  auth,
  authorize('agent', 'developer', 'admin'),
  body('title').trim().isLength({ min: 5, max: 200 }).withMessage('Title must be between 5 and 200 characters'),
  body('description').trim().isLength({ min: 20, max: 2000 }).withMessage('Description must be between 20 and 2000 characters'),
  body('propertyType').isIn(['condo', 'apartment', 'landed', 'townhouse', 'bungalow', 'studio', 'penthouse', 'duplex']),
  body('listingType').isIn(['sale', 'rent']),
  body('price.amount').isNumeric().isFloat({ min: 0 }).withMessage('Price must be a positive number'),
  body('details.bedrooms').isInt({ min: 0 }).withMessage('Bedrooms must be a non-negative integer'),
  body('details.bathrooms').isInt({ min: 0 }).withMessage('Bathrooms must be a non-negative integer'),
  body('details.builtUpSize').isNumeric().isFloat({ min: 0 }).withMessage('Built-up size must be a positive number'),
  body('location.address').trim().isLength({ min: 5 }).withMessage('Address is required'),
  body('location.city').trim().isLength({ min: 2 }).withMessage('City is required'),
  body('location.state').trim().isLength({ min: 2 }).withMessage('State is required'),
  body('location.postcode').matches(/^\d{5}$/).withMessage('Please enter a valid Malaysian postcode')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    // Create property with user as the listing agent
    const propertyData = {
      ...req.body,
      listedBy: req.user.id
    };

    const property = new Property(propertyData);

    // Calculate initial property score
    property.calculatePropertyScore();

    await property.save();

    // Populate the listedBy field for response
    await property.populate('listedBy', 'name email phone business');

    res.status(201).json({
      success: true,
      message: 'Property listed successfully',
      data: {
        property
      }
    });

  } catch (error) {
    console.error('Create property error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating property'
    });
  }
});

// @route   PUT /api/properties/:id
// @desc    Update property listing
// @access  Private (Owner/Admin only)
router.put('/:id', [
  auth,
  body('title').optional().trim().isLength({ min: 5, max: 200 }).withMessage('Title must be between 5 and 200 characters'),
  body('description').optional().trim().isLength({ min: 20, max: 2000 }).withMessage('Description must be between 20 and 2000 characters'),
  body('price.amount').optional().isNumeric().isFloat({ min: 0 }).withMessage('Price must be a positive number')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const property = await Property.findById(req.params.id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      });
    }

    // Check ownership (only owner or admin can update)
    if (property.listedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this property'
      });
    }

    // Update property
    Object.keys(req.body).forEach(key => {
      if (key !== 'listedBy') { // Prevent changing the listing agent
        property[key] = req.body[key];
      }
    });

    // Recalculate property score if relevant fields changed
    if (req.body.price || req.body.amenities || req.body.nearbyFacilities) {
      property.calculatePropertyScore();
    }

    await property.save();
    await property.populate('listedBy', 'name email phone business');

    res.json({
      success: true,
      message: 'Property updated successfully',
      data: {
        property
      }
    });

  } catch (error) {
    console.error('Update property error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating property'
    });
  }
});

// @route   DELETE /api/properties/:id
// @desc    Delete property listing
// @access  Private (Owner/Admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      });
    }

    // Check ownership
    if (property.listedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this property'
      });
    }

    await Property.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Property deleted successfully'
    });

  } catch (error) {
    console.error('Delete property error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting property'
    });
  }
});

// @route   POST /api/properties/:id/save
// @desc    Save/unsave property for user
// @access  Private
router.post('/:id/save', auth, async (req, res) => {
  try {
    const property = await Property.findById(req.params.id);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      });
    }

    const user = await User.findById(req.user.id);

    // Check if property is already saved
    const existingSave = user.behaviorData.savedProperties.find(
      save => save.propertyId.toString() === property._id.toString()
    );

    let action;
    if (existingSave) {
      // Remove from saved properties
      user.behaviorData.savedProperties = user.behaviorData.savedProperties.filter(
        save => save.propertyId.toString() !== property._id.toString()
      );
      action = 'unsaved';

      // Record unsave interaction
      const interaction = new Interaction({
        user: req.user.id,
        property: property._id,
        type: 'unsave'
      });
      await interaction.save();

      // Decrement save count
      await Property.findByIdAndUpdate(property._id, {
        $inc: { 'analytics.saves': -1 }
      });

    } else {
      // Add to saved properties
      user.behaviorData.savedProperties.push({
        propertyId: property._id,
        timestamp: new Date()
      });
      action = 'saved';

      // Record save interaction
      const interaction = new Interaction({
        user: req.user.id,
        property: property._id,
        type: 'save'
      });
      await interaction.save();

      // Increment save count
      await Property.findByIdAndUpdate(property._id, {
        $inc: { 'analytics.saves': 1 }
      });
    }

    await user.save();

    res.json({
      success: true,
      message: `Property ${action} successfully`,
      data: {
        action,
        saved: action === 'saved'
      }
    });

  } catch (error) {
    console.error('Save property error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while saving property'
    });
  }
});

// @route   POST /api/properties/:id/inquiry
// @desc    Send inquiry about property
// @access  Private
router.post('/:id/inquiry', [
  auth,
  body('message').trim().isLength({ min: 10, max: 1000 }).withMessage('Message must be between 10 and 1000 characters'),
  body('contactMethod').optional().isIn(['phone', 'email', 'whatsapp', 'form'])
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const property = await Property.findById(req.params.id).populate('listedBy');

    if (!property) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      });
    }

    const { message, contactMethod } = req.body;

    // Record inquiry interaction
    const interaction = new Interaction({
      user: req.user.id,
      property: property._id,
      type: 'inquiry',
      details: {
        message,
        contactMethod: contactMethod || 'form'
      }
    });
    await interaction.save();

    // Update user's inquiry history
    const user = await User.findById(req.user.id);
    user.behaviorData.inquiries.push({
      propertyId: property._id,
      message,
      timestamp: new Date()
    });
    await user.save();

    // Update property analytics
    await Property.findByIdAndUpdate(property._id, {
      $inc: { 'analytics.inquiries': 1 }
    });

    // Here you would typically send notification to the agent
    // For now, we'll just return success

    res.json({
      success: true,
      message: 'Inquiry sent successfully',
      data: {
        inquiryId: interaction._id,
        agentContact: {
          name: property.listedBy.name,
          email: property.listedBy.email,
          phone: property.listedBy.phone
        }
      }
    });

  } catch (error) {
    console.error('Send inquiry error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while sending inquiry'
    });
  }
});

module.exports = router;
