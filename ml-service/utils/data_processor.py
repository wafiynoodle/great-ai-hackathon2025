from datetime import datetime

class DataProcessor:
    def __init__(self):
        pass

    def process_properties(self, properties):
        # Pass-through with safe defaults for demo
        processed = []
        for p in properties:
            processed.append({
                'id': p.get('id'),
                'property_type': p.get('property_type'),
                'price': p.get('price', 0),
                'location': p.get('location', {}),
                'details': p.get('details', {}),
                'amenities': p.get('amenities', []),
                'nearby_facilities': p.get('nearby_facilities', []),
                'ai_features': p.get('ai_features', {})
            })
        return processed

    def process_user_data(self, user_preferences, user_behavior):
        return {
            'preferences': {
                'property_types': user_preferences.get('propertyTypes', []),
                'budget_range': user_preferences.get('budgetRange', {}),
                'preferred_locations': user_preferences.get('preferredLocations', []),
                'amenities': user_preferences.get('amenities', []),
                'nearby_facilities': user_preferences.get('nearbyFacilities', [])
            },
            'behavior': {
                'viewed_properties': user_behavior.get('viewed_properties', []),
                'saved_properties': user_behavior.get('saved_properties', []),
                'search_history': user_behavior.get('search_history', [])
            }
        }

    def process_user_for_lead_scoring(self, user_data, interactions):
        # Minimal mapping to expected structure in lead_scoring
        return {
            'user_features': {
                'profile': user_data.get('profile', {}),
                'preferences': user_data.get('preferences', {})
            } if False else {  # flatten for simplicity
                'age': 30
            },
            'behavior_features': {
                'total_interactions': len(interactions)
            }
        }

    def process_property_for_pricing(self, property_features):
        # Provide defaults used by price prediction stub
        details = property_features.get('details', {})
        amenities = property_features.get('amenities', [])
        return {
            'builtUpSize': details.get('builtUpSize', 900),
            'bedrooms': details.get('bedrooms', 2),
            'bathrooms': details.get('bathrooms', 2),
            'amenities_count': len(amenities),
            'city': property_features.get('location', {}).get('city', '')
        }

    def process_market_data(self, market_data):
        # Echo input with computed placeholders
        return {
            'trend': 'stable',
            'median_price_psf': market_data.get('median_price_psf', 700),
            'yoy_growth': market_data.get('yoy_growth', 0.03),
            'demand_index': market_data.get('demand_index', 60)
        }
