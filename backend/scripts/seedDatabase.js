/* eslint-disable no-console */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Property = require('../models/Property');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/real-estate-ai';

async function run() {
  try {
    await mongoose.connect(MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to MongoDB for seeding');

    // Wipe existing minimal collections (safe in dev only)
    await User.deleteMany({});
    await Property.deleteMany({});

    // Create demo users
    const agent = await User.create({
      name: 'Demo Agent',
      email: 'agent@example.com',
      password: 'Password123',
      role: 'agent',
      phone: '+60123456789',
      business: { companyName: 'AI Realty Sdn Bhd', yearsOfExperience: 5, specializations: ['residential'] }
    });

    const buyer = await User.create({
      name: 'Demo Buyer',
      email: 'buyer@example.com',
      password: 'Password123',
      role: 'buyer',
      phone: '+60111222333',
      preferences: {
        propertyTypes: ['condo', 'apartment'],
        budgetRange: { min: 300000, max: 800000 },
        preferredLocations: [ { state: 'Selangor', city: 'Petaling Jaya' }, { state: 'Kuala Lumpur', city: 'Kuala Lumpur' } ],
        amenities: ['gym', 'pool', 'parking'],
        nearbyFacilities: ['lrt', 'hospital', 'school'],
        bedroomCount: { min: 2, max: 4 },
        bathroomCount: { min: 2, max: 3 }
      }
    });

    // Create demo properties
    const propsData = [
      {
        title: 'Modern Condo near LRT, PJ',
        description: 'Bright 3-bedroom condo with pool, gym, and security. Walking distance to LRT and malls.',
        propertyType: 'condo',
        listingType: 'sale',
        price: { amount: 650000, currency: 'MYR' },
        details: { bedrooms: 3, bathrooms: 2, builtUpSize: 1100, parkingSpaces: 2, yearBuilt: 2018, furnishing: 'partially-furnished' },
        location: { address: 'Section 14, Petaling Jaya', city: 'Petaling Jaya', state: 'Selangor', postcode: '46200' },
        amenities: ['gym', 'pool', 'parking', 'security', 'lift', 'balcony'],
        nearbyFacilities: [ { type: 'lrt', name: 'Asia Jaya LRT', distance: 800, walkingTime: 10 }, { type: 'hospital', name: 'Assunta Hospital', distance: 1500, walkingTime: 20 } ],
        images: [ { url: 'https://picsum.photos/seed/pj1/800/450', isPrimary: true } ],
        listedBy: agent._id,
        featured: true,
        malaysianData: { districtAmenities: { electricityAccess: 99, pipedWaterAccess: 98, internetAccess: 90 }, marketData: { averagePricePerSqft: 700, priceGrowthRate: 0.03, transactionVolume: 120 } }
      },
      {
        title: 'KL City Apartment - High Floor View',
        description: '2-bedroom apartment in Kuala Lumpur with easy MRT access. Great for young professionals.',
        propertyType: 'apartment',
        listingType: 'sale',
        price: { amount: 780000, currency: 'MYR' },
        details: { bedrooms: 2, bathrooms: 2, builtUpSize: 900, parkingSpaces: 1, yearBuilt: 2020, furnishing: 'fully-furnished' },
        location: { address: 'Jalan Tun Razak', city: 'Kuala Lumpur', state: 'Kuala Lumpur', postcode: '50400' },
        amenities: ['gym', 'pool', 'parking', 'security', 'lift'],
        nearbyFacilities: [ { type: 'mrt', name: 'Tun Razak Exchange', distance: 600, walkingTime: 8 }, { type: 'mall', name: 'Pavilion KL', distance: 1800, walkingTime: 22 } ],
        images: [ { url: 'https://picsum.photos/seed/kl1/800/450', isPrimary: true } ],
        listedBy: agent._id,
        featured: true,
        malaysianData: { districtAmenities: { electricityAccess: 99, pipedWaterAccess: 99, internetAccess: 95 }, marketData: { averagePricePerSqft: 1200, priceGrowthRate: 0.05, transactionVolume: 230 } }
      },
      {
        title: 'Family Landed Home in Shah Alam',
        description: 'Spacious landed house with garden, ideal for families. Near schools and parks.',
        propertyType: 'landed',
        listingType: 'sale',
        price: { amount: 950000, currency: 'MYR' },
        details: { bedrooms: 4, bathrooms: 3, builtUpSize: 2200, landSize: 3000, parkingSpaces: 2, yearBuilt: 2012, furnishing: 'unfurnished' },
        location: { address: 'Section 13, Shah Alam', city: 'Shah Alam', state: 'Selangor', postcode: '40100' },
        amenities: ['parking', 'garden', 'security'],
        nearbyFacilities: [ { type: 'school', name: 'SK Section 13', distance: 500, walkingTime: 7 }, { type: 'park', name: 'Community Park', distance: 400, walkingTime: 5 } ],
        images: [ { url: 'https://picsum.photos/seed/sa1/800/450', isPrimary: true } ],
        listedBy: agent._id,
        featured: false,
        malaysianData: { districtAmenities: { electricityAccess: 98, pipedWaterAccess: 96, internetAccess: 85 }, marketData: { averagePricePerSqft: 450, priceGrowthRate: 0.02, transactionVolume: 60 } }
      }
    ];

    const properties = await Property.insertMany(propsData);
    // Compute AI scores
    for (const p of properties) {
      p.calculatePropertyScore();
      await p.save();
    }

    console.log(`Seeded: 2 users (agent, buyer), ${properties.length} properties.`);
    console.log('Login demo accounts:');
    console.log('  Agent -> agent@example.com / Password123');
    console.log('  Buyer -> buyer@example.com / Password123');

    await mongoose.disconnect();
    console.log('Seeding complete.');
    process.exit(0);
  } catch (e) {
    console.error('Seed error:', e);
    process.exit(1);
  }
}

run();
