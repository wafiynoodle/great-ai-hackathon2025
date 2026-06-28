const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
  // Basic Property Information
  title: {
    type: String,
    required: [true, 'Property title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Property description is required'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  propertyType: {
    type: String,
    required: [true, 'Property type is required'],
    enum: ['condo', 'apartment', 'landed', 'townhouse', 'bungalow', 'studio', 'penthouse', 'duplex']
  },
  listingType: {
    type: String,
    required: [true, 'Listing type is required'],
    enum: ['sale', 'rent']
  },
  
  // Pricing Information
  price: {
    amount: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative']
    },
    currency: {
      type: String,
      default: 'MYR'
    },
    pricePerSqft: Number,
    negotiable: {
      type: Boolean,
      default: true
    }
  },
  
  // Property Details
  details: {
    bedrooms: {
      type: Number,
      required: [true, 'Number of bedrooms is required'],
      min: [0, 'Bedrooms cannot be negative']
    },
    bathrooms: {
      type: Number,
      required: [true, 'Number of bathrooms is required'],
      min: [0, 'Bathrooms cannot be negative']
    },
    builtUpSize: {
      type: Number,
      required: [true, 'Built-up size is required'],
      min: [0, 'Size cannot be negative']
    },
    landSize: Number,
    parkingSpaces: {
      type: Number,
      default: 0,
      min: [0, 'Parking spaces cannot be negative']
    },
    floorLevel: Number,
    totalFloors: Number,
    yearBuilt: {
      type: Number,
      min: [1900, 'Year built seems too old'],
      max: [new Date().getFullYear() + 5, 'Year built cannot be in the far future']
    },
    furnishing: {
      type: String,
      enum: ['unfurnished', 'partially-furnished', 'fully-furnished'],
      default: 'unfurnished'
    },
    tenure: {
      type: String,
      enum: ['freehold', 'leasehold', '99-years', '999-years'],
      default: 'freehold'
    }
  },
  
  // Location Information
  location: {
    address: {
      type: String,
      required: [true, 'Address is required']
    },
    city: {
      type: String,
      required: [true, 'City is required']
    },
    state: {
      type: String,
      required: [true, 'State is required']
    },
    postcode: {
      type: String,
      required: [true, 'Postcode is required'],
      match: [/^\d{5}$/, 'Please enter a valid Malaysian postcode']
    },
    district: String,
    coordinates: {
      latitude: {
        type: Number,
        min: [-90, 'Invalid latitude'],
        max: [90, 'Invalid latitude']
      },
      longitude: {
        type: Number,
        min: [-180, 'Invalid longitude'],
        max: [180, 'Invalid longitude']
      }
    }
  },
  
  // Amenities and Features
  amenities: [{
    type: String,
    enum: [
      'gym', 'pool', 'parking', 'security', 'playground', 'bbq', 'garden', 
      'lift', 'balcony', 'air-conditioning', 'kitchen-cabinet', 'water-heater',
      'built-in-wardrobe', 'study-room', 'maid-room', 'utility-room'
    ]
  }],
  
  nearbyFacilities: [{
    type: {
      type: String,
      enum: ['school', 'hospital', 'mall', 'lrt', 'mrt', 'bus', 'highway', 'park', 'restaurant', 'bank']
    },
    name: String,
    distance: Number, // in meters
    walkingTime: Number // in minutes
  }],
  
  // Media
  images: [{
    url: {
      type: String,
      required: true
    },
    caption: String,
    isPrimary: {
      type: Boolean,
      default: false
    }
  }],
  virtualTourUrl: String,
  floorPlanUrl: String,
  
  // Agent/Developer Information
  listedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Listed by agent is required']
  },
  developer: {
    name: String,
    contact: String
  },
  
  // Malaysian Specific Data
  malaysianData: {
    // From MapIT API
    nearestLRT: {
      name: String,
      distance: Number,
      walkingTime: Number
    },
    nearestMRT: {
      name: String,
      distance: Number,
      walkingTime: Number
    },
    
    // From data.gov.my
    districtAmenities: {
      electricityAccess: Number, // percentage
      pipedWaterAccess: Number, // percentage
      internetAccess: Number // percentage
    },
    
    // From MP Data
    marketData: {
      averagePricePerSqft: Number,
      priceGrowthRate: Number, // year-over-year
      transactionVolume: Number,
      daysOnMarket: Number
    }
  },
  
  // AI/ML Features
  aiFeatures: {
    recommendationScore: {
      type: Number,
      min: [0, 'Score cannot be negative'],
      max: [100, 'Score cannot exceed 100'],
      default: 0
    },
    priceAccuracy: {
      predictedPrice: Number,
      confidenceLevel: Number
    },
    demandScore: {
      type: Number,
      min: [0, 'Score cannot be negative'],
      max: [100, 'Score cannot exceed 100'],
      default: 0
    },
    tags: [String] // AI-generated tags like "family-friendly", "investment-potential", etc.
  },
  
  // Analytics
  analytics: {
    views: {
      type: Number,
      default: 0
    },
    inquiries: {
      type: Number,
      default: 0
    },
    saves: {
      type: Number,
      default: 0
    },
    lastViewed: Date,
    averageViewDuration: Number, // in seconds
    conversionRate: Number // inquiries / views
  },
  
  // Status
  status: {
    type: String,
    enum: ['active', 'pending', 'sold', 'rented', 'withdrawn'],
    default: 'active'
  },
  featured: {
    type: Boolean,
    default: false
  },
  verified: {
    type: Boolean,
    default: false
  },
  
  // Timestamps
  dateAvailable: Date,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for better query performance
propertySchema.index({ 'location.city': 1, 'location.state': 1 });
propertySchema.index({ propertyType: 1, listingType: 1 });
propertySchema.index({ 'price.amount': 1 });
propertySchema.index({ 'details.bedrooms': 1, 'details.bathrooms': 1 });
propertySchema.index({ status: 1 });
propertySchema.index({ featured: -1, createdAt: -1 });
propertySchema.index({ 'location.coordinates.latitude': 1, 'location.coordinates.longitude': 1 });
propertySchema.index({ 'aiFeatures.recommendationScore': -1 });

// Text index for search functionality
propertySchema.index({
  title: 'text',
  description: 'text',
  'location.address': 'text',
  'location.city': 'text'
});

// Pre-save middleware to update timestamp
propertySchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Calculate price per sqft if not provided
  if (this.details.builtUpSize && this.price.amount && !this.price.pricePerSqft) {
    this.price.pricePerSqft = Math.round(this.price.amount / this.details.builtUpSize);
  }
  
  // Calculate conversion rate
  if (this.analytics.views > 0) {
    this.analytics.conversionRate = (this.analytics.inquiries / this.analytics.views) * 100;
  }
  
  next();
});

// Virtual for primary image
propertySchema.virtual('primaryImage').get(function() {
  const primary = this.images.find(img => img.isPrimary);
  return primary ? primary.url : (this.images.length > 0 ? this.images[0].url : null);
});

// Virtual for location string
propertySchema.virtual('fullLocation').get(function() {
  return `${this.location.address}, ${this.location.city}, ${this.location.state} ${this.location.postcode}`;
});

// Method to calculate property score based on various factors
propertySchema.methods.calculatePropertyScore = function() {
  let score = 50; // Base score
  
  // Price competitiveness (compared to market average)
  if (this.malaysianData.marketData.averagePricePerSqft) {
    const priceRatio = this.price.pricePerSqft / this.malaysianData.marketData.averagePricePerSqft;
    if (priceRatio < 0.9) score += 15; // Below market price
    else if (priceRatio > 1.1) score -= 10; // Above market price
  }
  
  // Amenities score
  score += Math.min(20, this.amenities.length * 2);
  
  // Nearby facilities score
  score += Math.min(15, this.nearbyFacilities.length * 1.5);
  
  // Property age (newer is better)
  if (this.details.yearBuilt) {
    const age = new Date().getFullYear() - this.details.yearBuilt;
    if (age < 5) score += 10;
    else if (age < 10) score += 5;
    else if (age > 20) score -= 5;
  }
  
  // Size score (reasonable size gets bonus)
  if (this.details.builtUpSize >= 800 && this.details.builtUpSize <= 2000) {
    score += 5;
  }
  
  this.aiFeatures.recommendationScore = Math.min(100, Math.max(0, score));
  return this.aiFeatures.recommendationScore;
};

// Method to increment view count
propertySchema.methods.incrementViews = function() {
  this.analytics.views += 1;
  this.analytics.lastViewed = new Date();
  return this.save();
};

// Method to add inquiry
propertySchema.methods.addInquiry = function() {
  this.analytics.inquiries += 1;
  return this.save();
};

// Static method to find similar properties
propertySchema.statics.findSimilar = function(propertyId, limit = 5) {
  return this.findById(propertyId)
    .then(property => {
      if (!property) return [];
      
      return this.find({
        _id: { $ne: propertyId },
        propertyType: property.propertyType,
        'location.city': property.location.city,
        'price.amount': {
          $gte: property.price.amount * 0.8,
          $lte: property.price.amount * 1.2
        },
        status: 'active'
      })
      .limit(limit)
      .sort({ 'aiFeatures.recommendationScore': -1 });
    });
};

module.exports = mongoose.model('Property', propertySchema);
