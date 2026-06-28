const mongoose = require('mongoose');

const interactionSchema = new mongoose.Schema({
  // User and Property References
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User is required']
  },
  property: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Property',
    required: [true, 'Property is required']
  },
  
  // Interaction Type
  type: {
    type: String,
    required: [true, 'Interaction type is required'],
    enum: [
      'view', 'save', 'unsave', 'inquiry', 'call', 'email', 
      'share', 'report', 'schedule_viewing', 'feedback'
    ]
  },
  
  // Interaction Details
  details: {
    // For views
    duration: Number, // in seconds
    source: {
      type: String,
      enum: ['search', 'recommendation', 'featured', 'similar', 'direct', 'social']
    },
    
    // For inquiries
    message: String,
    contactMethod: {
      type: String,
      enum: ['phone', 'email', 'whatsapp', 'form']
    },
    
    // For feedback
    rating: {
      type: Number,
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5']
    },
    comment: String,
    
    // For scheduling
    preferredDate: Date,
    preferredTime: String,
    
    // Additional metadata
    deviceType: {
      type: String,
      enum: ['desktop', 'mobile', 'tablet']
    },
    userAgent: String,
    ipAddress: String,
    location: {
      city: String,
      state: String,
      country: String
    }
  },
  
  // Response from Agent (if applicable)
  agentResponse: {
    responded: {
      type: Boolean,
      default: false
    },
    responseTime: Date,
    message: String,
    followUpScheduled: Date
  },
  
  // Timestamps
  timestamp: {
    type: Date,
    default: Date.now
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for analytics and performance
interactionSchema.index({ user: 1, timestamp: -1 });
interactionSchema.index({ property: 1, timestamp: -1 });
interactionSchema.index({ type: 1, timestamp: -1 });
interactionSchema.index({ 'details.source': 1 });
interactionSchema.index({ timestamp: -1 });

// Static method to get user interaction summary
interactionSchema.statics.getUserInteractionSummary = function(userId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    {
      $match: {
        user: mongoose.Types.ObjectId(userId),
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: '$type',
        count: { $sum: 1 },
        avgDuration: { $avg: '$details.duration' },
        lastInteraction: { $max: '$timestamp' }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);
};

// Static method to get property interaction summary
interactionSchema.statics.getPropertyInteractionSummary = function(propertyId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    {
      $match: {
        property: mongoose.Types.ObjectId(propertyId),
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          type: '$type',
          date: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$timestamp'
            }
          }
        },
        count: { $sum: 1 },
        uniqueUsers: { $addToSet: '$user' }
      }
    },
    {
      $group: {
        _id: '$_id.type',
        totalCount: { $sum: '$count' },
        uniqueUserCount: { $sum: { $size: '$uniqueUsers' } },
        dailyData: {
          $push: {
            date: '$_id.date',
            count: '$count'
          }
        }
      }
    }
  ]);
};

// Static method to get trending properties
interactionSchema.statics.getTrendingProperties = function(limit = 10, days = 7) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    {
      $match: {
        type: { $in: ['view', 'save', 'inquiry'] },
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: '$property',
        viewCount: {
          $sum: { $cond: [{ $eq: ['$type', 'view'] }, 1, 0] }
        },
        saveCount: {
          $sum: { $cond: [{ $eq: ['$type', 'save'] }, 1, 0] }
        },
        inquiryCount: {
          $sum: { $cond: [{ $eq: ['$type', 'inquiry'] }, 1, 0] }
        },
        uniqueUsers: { $addToSet: '$user' },
        avgDuration: { $avg: '$details.duration' }
      }
    },
    {
      $addFields: {
        trendingScore: {
          $add: [
            { $multiply: ['$viewCount', 1] },
            { $multiply: ['$saveCount', 3] },
            { $multiply: ['$inquiryCount', 5] },
            { $multiply: [{ $size: '$uniqueUsers' }, 2] }
          ]
        }
      }
    },
    {
      $sort: { trendingScore: -1 }
    },
    {
      $limit: limit
    },
    {
      $lookup: {
        from: 'properties',
        localField: '_id',
        foreignField: '_id',
        as: 'property'
      }
    },
    {
      $unwind: '$property'
    }
  ]);
};

// Method to calculate engagement score for a user
interactionSchema.statics.calculateUserEngagementScore = function(userId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.aggregate([
    {
      $match: {
        user: mongoose.Types.ObjectId(userId),
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: null,
        totalInteractions: { $sum: 1 },
        viewCount: {
          $sum: { $cond: [{ $eq: ['$type', 'view'] }, 1, 0] }
        },
        saveCount: {
          $sum: { $cond: [{ $eq: ['$type', 'save'] }, 1, 0] }
        },
        inquiryCount: {
          $sum: { $cond: [{ $eq: ['$type', 'inquiry'] }, 1, 0] }
        },
        avgViewDuration: {
          $avg: {
            $cond: [
              { $eq: ['$type', 'view'] },
              '$details.duration',
              null
            ]
          }
        },
        uniqueProperties: { $addToSet: '$property' },
        sessionDays: {
          $addToSet: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$timestamp'
            }
          }
        }
      }
    },
    {
      $addFields: {
        engagementScore: {
          $add: [
            { $multiply: ['$viewCount', 1] },
            { $multiply: ['$saveCount', 3] },
            { $multiply: ['$inquiryCount', 5] },
            { $multiply: [{ $size: '$uniqueProperties' }, 2] },
            { $multiply: [{ $size: '$sessionDays' }, 2] },
            { $cond: [{ $gte: ['$avgViewDuration', 60] }, 10, 0] }
          ]
        },
        propertyDiversity: { $size: '$uniqueProperties' },
        sessionFrequency: { $size: '$sessionDays' }
      }
    }
  ]);
};

module.exports = mongoose.model('Interaction', interactionSchema);
