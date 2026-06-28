from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
import logging
from dotenv import load_dotenv

# Import our ML modules
from models.recommendation_engine import RecommendationEngine
from models.lead_scoring import LeadScoringModel
from models.price_prediction import PricePredictionModel
from models.sentiment_analysis import SentimentAnalyzer
from utils.data_processor import DataProcessor
from utils.malaysian_api_client import MalaysianAPIClient

# Load environment variables
load_dotenv()

# Initialize Flask app
app = Flask(__name__)
CORS(app)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Initialize ML models
recommendation_engine = RecommendationEngine()
lead_scoring_model = LeadScoringModel()
price_prediction_model = PricePredictionModel()
sentiment_analyzer = SentimentAnalyzer()
data_processor = DataProcessor()
malaysian_api_client = MalaysianAPIClient()

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'models_loaded': {
            'recommendation_engine': recommendation_engine.is_loaded,
            'lead_scoring': lead_scoring_model.is_loaded,
            'price_prediction': price_prediction_model.is_loaded,
            'sentiment_analyzer': sentiment_analyzer.is_loaded
        }
    }), 200

@app.route('/recommend', methods=['POST'])
def get_recommendations():
    """
    Get personalized property recommendations for a user
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        user_id = data.get('user_id')
        user_preferences = data.get('user_preferences', {})
        user_behavior = data.get('user_behavior', {})
        properties = data.get('properties', [])
        
        if not user_id or not properties:
            return jsonify({'error': 'user_id and properties are required'}), 400
        
        # Process the data
        processed_properties = data_processor.process_properties(properties)
        processed_user_data = data_processor.process_user_data(user_preferences, user_behavior)
        
        # Get recommendations from the ML model
        recommendations = recommendation_engine.get_recommendations(
            user_data=processed_user_data,
            properties=processed_properties,
            top_k=len(properties)
        )
        
        logger.info(f"Generated {len(recommendations)} recommendations for user {user_id}")
        
        return jsonify({
            'success': True,
            'recommendations': recommendations,
            'model_version': recommendation_engine.version,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_recommendations: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.route('/lead-score', methods=['POST'])
def calculate_lead_score():
    """
    Calculate lead score for a user based on their profile and behavior
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        user_data = data.get('user_data', {})
        interactions = data.get('interactions', [])
        
        # Process user data
        processed_data = data_processor.process_user_for_lead_scoring(user_data, interactions)
        
        # Calculate lead score
        lead_score = lead_scoring_model.predict_lead_score(processed_data)
        
        # Get score breakdown
        score_factors = lead_scoring_model.get_score_factors(processed_data)
        
        return jsonify({
            'success': True,
            'lead_score': float(lead_score),
            'score_factors': score_factors,
            'risk_level': lead_scoring_model.get_risk_level(lead_score),
            'recommendations': lead_scoring_model.get_recommendations(lead_score, score_factors),
            'model_version': lead_scoring_model.version
        }), 200
        
    except Exception as e:
        logger.error(f"Error in calculate_lead_score: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.route('/predict-price', methods=['POST'])
def predict_property_price():
    """
    Predict property price based on features
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        property_features = data.get('property_features', {})
        
        # Process property features
        processed_features = data_processor.process_property_for_pricing(property_features)
        
        # Predict price
        predicted_price = price_prediction_model.predict_price(processed_features)
        confidence_interval = price_prediction_model.get_confidence_interval(processed_features)
        
        # Get price factors
        price_factors = price_prediction_model.get_price_factors(processed_features)
        
        return jsonify({
            'success': True,
            'predicted_price': float(predicted_price),
            'confidence_interval': {
                'lower': float(confidence_interval[0]),
                'upper': float(confidence_interval[1])
            },
            'price_factors': price_factors,
            'market_comparison': price_prediction_model.get_market_comparison(
                predicted_price, property_features
            ),
            'model_version': price_prediction_model.version
        }), 200
        
    except Exception as e:
        logger.error(f"Error in predict_property_price: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.route('/analyze-sentiment', methods=['POST'])
def analyze_sentiment():
    """
    Analyze sentiment of user feedback or reviews
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        texts = data.get('texts', [])
        
        if not texts:
            return jsonify({'error': 'texts array is required'}), 400
        
        # Analyze sentiment for each text
        results = []
        for text in texts:
            sentiment_result = sentiment_analyzer.analyze_sentiment(text)
            results.append(sentiment_result)
        
        # Get overall sentiment summary
        overall_sentiment = sentiment_analyzer.get_overall_sentiment(results)
        
        return jsonify({
            'success': True,
            'results': results,
            'overall_sentiment': overall_sentiment,
            'model_version': sentiment_analyzer.version
        }), 200
        
    except Exception as e:
        logger.error(f"Error in analyze_sentiment: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.route('/market-insights', methods=['POST'])
def get_market_insights():
    """
    Get market insights for a specific location or property type
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        location = data.get('location', {})
        property_type = data.get('property_type')
        time_period = data.get('time_period', 30)  # days
        
        # Get market data from Malaysian APIs
        market_data = malaysian_api_client.get_market_insights(
            location=location,
            property_type=property_type,
            time_period=time_period
        )
        
        # Process and analyze the market data
        insights = data_processor.process_market_data(market_data)
        
        return jsonify({
            'success': True,
            'insights': insights,
            'data_sources': ['MP Data', 'data.gov.my', 'MapIT'],
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_market_insights: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.route('/train-models', methods=['POST'])
def train_models():
    """
    Retrain ML models with new data (for admin use)
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        model_type = data.get('model_type', 'all')
        training_data = data.get('training_data', {})
        
        results = {}
        
        if model_type in ['all', 'recommendation']:
            results['recommendation'] = recommendation_engine.retrain(
                training_data.get('recommendation_data', {})
            )
        
        if model_type in ['all', 'lead_scoring']:
            results['lead_scoring'] = lead_scoring_model.retrain(
                training_data.get('lead_scoring_data', {})
            )
        
        if model_type in ['all', 'price_prediction']:
            results['price_prediction'] = price_prediction_model.retrain(
                training_data.get('price_data', {})
            )
        
        return jsonify({
            'success': True,
            'training_results': results,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"Error in train_models: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.route('/model-performance', methods=['GET'])
def get_model_performance():
    """
    Get performance metrics for all ML models
    """
    try:
        performance_metrics = {
            'recommendation_engine': recommendation_engine.get_performance_metrics(),
            'lead_scoring': lead_scoring_model.get_performance_metrics(),
            'price_prediction': price_prediction_model.get_performance_metrics(),
            'sentiment_analyzer': sentiment_analyzer.get_performance_metrics()
        }
        
        return jsonify({
            'success': True,
            'performance_metrics': performance_metrics,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"Error in get_model_performance: {str(e)}")
        return jsonify({'error': 'Internal server error', 'details': str(e)}), 500

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({'error': 'Internal server error'}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8000))
    debug = os.environ.get('PYTHON_ENV', 'development') == 'development'
    
    logger.info(f"Starting ML Service on port {port}")
    logger.info(f"Debug mode: {debug}")
    
    app.run(host='0.0.0.0', port=port, debug=debug)
