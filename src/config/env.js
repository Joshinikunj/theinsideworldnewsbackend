require('dotenv').config();

/**
 * Centralized, validated environment config.
 * Never read process.env directly anywhere else in the app.
 */
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  apiPrefix: process.env.API_PREFIX || '/api/v1', 

  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/enterprise_app',

  corsOrigin: process.env.CORS_ORIGIN || '*',

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 200,
  },

  logLevel: process.env.LOG_LEVEL || 'info',
  
};

module.exports = env;
