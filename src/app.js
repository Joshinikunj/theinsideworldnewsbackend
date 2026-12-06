const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const routes = require('.');
const notFound = require('./middlewares/notFound');
const { errorConverter, errorHandler } = require('./middlewares/errorHandler');

const requestContextMiddleware = require('./middlewares/requestContext');
const encryption = require('./utils/encryption');


const app = express();

app.set('trust proxy', 1);

// ---- Security & parsing middleware ----
app.use(helmet());
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json({ limit: '10kb' }));

app.use(encryption());

app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());
app.use(compression());
// app.use(mongoSanitize()); // strips $ and . from req data (NoSQL injection)
app.use(xss());           // sanitizes user input from malicious HTML/JS

if (env.nodeEnv === 'development') {
  morgan.token('date-time', () => {
    const now = new Date();

    const date = now.toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    });

    const time = now.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).replace(/\b(am|pm)\b/i, match => match.toUpperCase());

    return `${date.slice(0, 6)}'${date.slice(6)}, ${time}`;
  });

  app.use(
    morgan('[:date-time] :method :url :status :response-time ms - :res[content-length]')
  );
  // app.use(morgan('dev'));
}

// ---- Rate limiting (applies to all API routes) ----
const limiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use(env.apiPrefix, limiter);

// ---- Health check ---- 
app.get('/', (req, res) =>
  res.status(200).json({
    service: 'THE INSIDE WORD NEWS BE, 0',
    version: 'v1',
    environment: env.nodeEnv,
  })
);

app.use('/monitor', require('./other/monitor'));

app.get(`${env.apiPrefix}/health`, (req, res) => res.status(200).json({ status: 'ok', uptime: process.uptime() }));

// ---- API routes ----
app.use(env.apiPrefix, routes);

// ---- 404 + error handling (order matters: keep these last) ----
app.use(notFound);
app.use(errorConverter);
app.use(errorHandler);

module.exports = app; 
