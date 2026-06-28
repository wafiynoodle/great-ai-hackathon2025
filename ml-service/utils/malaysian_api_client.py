import os
from datetime import datetime

class MalaysianAPIClient:
    def __init__(self):
        self.mapit_api_key = os.getenv('MAPIT_API_KEY', 'demo')
        self.data_gov_api_key = os.getenv('DATAGOV_API_KEY', 'demo')

    def get_market_insights(self, location: dict, property_type: str = None, time_period: int = 30):
        # Stub response for demo purposes. Replace with real API calls.
        return {
            'location': location,
            'property_type': property_type or 'any',
            'time_period_days': time_period,
            'median_price_psf': 750,
            'yoy_growth': 0.035,
            'demand_index': 62,
            'generated_at': datetime.now().isoformat()
        }
