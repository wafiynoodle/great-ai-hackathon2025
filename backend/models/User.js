const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  // Basic Information
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  phone: {
    type: String,
    match: [/^(\+?6?01)[0-46-9]-*[0-9]{7,8}$/, 'Please enter a valid Malaysian phone number']
  },
  
  // User Role
  role: {
    type: String,
    enum: ['buyer', 'agent', 'developer', 'admin'],
    default: 'buyer'
  },
  
  // Profile Information
  profile: {
    avatar: String,
    dateOfBirth: Date,
    gender: {
      type: String,
      enum: ['male', 'female', 'other']
    },
    occupation: String,
    monthlyIncome: {
      type: Number,
      min: [0, 'Income cannot be negative']
    },
    maritalStatus: {
      type: String,
      enum: ['single', 'married', 'divorced', 'widowed']
    },
    familySize: {
      type: Number,
      min: [1, 'Family size must be at least 1'],
      max: [20, 'Family size cannot exceed 20']
    }
  },
  
  // Property Preferences (for buyers)
  preferences: {
    propertyTypes: [{
      type: String,
      enum: ['condo', 'apartment', 'landed', 'townhouse', 'bungalow', 'studio']
    }],
    budgetRange: {
      min: {
        type: Number,
        min: [0, 'Minimum budget cannot be negative']
      },
      max: {
        type: Number,
        min: [0, 'Maximum budget cannot be negative']
      }
    },
    preferredLocations: [{
      state: String,
      city: String,
      district: String
    }],
    amenities: [{
      type: String,
      enum: ['gym', 'pool', 'parking', 'security', 'playground', 'bbq', 'garden', 'lift', 'balcony']
    }],
    nearbyFacilities: [{
      type: String,
      enum: ['school', 'hospital', 'mall', 'lrt', 'mrt', 'bus', 'highway', 'park']
    }],
    bedroomCount: {
      min: Number,
      max: Number
    },
    bathroomCount: {
      min: Number,
      max: Number
    }
  },
  
  // Business Information (for agents/developers)
  business: {
    companyName: String,
    licenseNumber: String,
    yearsOfExperience: Number,
    specializations: [{
      type: String,
      enum: ['residential', 'commercial', 'industrial', 'luxury', 'affordable']
    }],
    serviceAreas: [{
      state: String,
      city: String
    }]
  },
  
  // AI/ML Related Fields
  behaviorData: {
    searchHistory: [{
      query: String,
      filters: mongoose.Schema.Types.Mixed,
      timestamp: {
        type: Date,
        default: Date.now
      }
    }],
    viewedProperties: [{
      propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property'
      },
      timestamp: {
        type: Date,
        default: Date.now
      },
      duration: Number // in seconds
    }],
    savedProperties: [{
      propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property'
      },
      timestamp: {
        type: Date,
        default: Date.now
      }
    }],
    inquiries: [{
      propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property'
      },
      message: String,
      timestamp: {
        type: Date,
        default: Date.now
      }
    }]
  },
  
  // Lead Scoring (for buyers)
  leadScore: {
    score: {
      type: Number,
      min: [0, 'Lead score cannot be negative'],
      max: [100, 'Lead score cannot exceed 100'],
      default: 0
    },
    factors: {
      budgetClarity: Number,
      locationSpecificity: Number,
      engagementLevel: Number,
      timeOnPlatform: Number,
      inquiryQuality: Number
    },
    lastUpdated: {
      type: Date,
      default: Date.now
    }
  },
  
  // Account Status
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationToken: String,
  passwordResetToken: String,
  passwordResetExpires: Date,
  
  // Timestamps
  lastLogin: Date,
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
userSchema.index({ email: 1 });
userSchema.index({ role: 1 });
userSchema.index({ 'leadScore.score': -1 });
userSchema.index({ 'preferences.budgetRange.min': 1, 'preferences.budgetRange.max': 1 });
userSchema.index({ 'preferences.preferredLocations.city': 1 });

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Pre-save middleware to update timestamp
userSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Instance method to check password
userSchema.methods.correctPassword = async function(candidatePassword, userPassword) {
  return await bcrypt.compare(candidatePassword, userPassword);
};

// Instance method to update lead score
userSchema.methods.updateLeadScore = function() {
  const factors = this.leadScore.factors;
  
  // Simple lead scoring algorithm
  const score = (
    (factors.budgetClarity || 0) * 0.25 +
    (factors.locationSpecificity || 0) * 0.20 +
    (factors.engagementLevel || 0) * 0.25 +
    (factors.timeOnPlatform || 0) * 0.15 +
    (factors.inquiryQuality || 0) * 0.15
  );
  
  this.leadScore.score = Math.min(100, Math.max(0, score));
  this.leadScore.lastUpdated = Date.now();
};

// Virtual for full name
userSchema.virtual('fullProfile').get(function() {
  return {
    ...this.toObject(),
    isHighValueLead: this.leadScore.score >= 70,
    profileCompleteness: this.calculateProfileCompleteness()
  };
});

// Method to calculate profile completeness
userSchema.methods.calculateProfileCompleteness = function() {
  let completeness = 0;
  const totalFields = 10;
  
  if (this.name) completeness++;
  if (this.email) completeness++;
  if (this.phone) completeness++;
  if (this.profile.dateOfBirth) completeness++;
  if (this.profile.occupation) completeness++;
  if (this.profile.monthlyIncome) completeness++;
  if (this.preferences.budgetRange.min && this.preferences.budgetRange.max) completeness++;
  if (this.preferences.propertyTypes.length > 0) completeness++;
  if (this.preferences.preferredLocations.length > 0) completeness++;
  if (this.preferences.amenities.length > 0) completeness++;
  
  return Math.round((completeness / totalFields) * 100);
};

module.exports = mongoose.model('User', userSchema);
