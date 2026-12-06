const express = require('express');
const rateLimit = require('express-rate-limit');
const authenticate = require('../auth/authenticate');
const { cleanTables } = require('./cleanTables');


const router = express.Router();

// Throttle login/refresh to slow down brute-force + token-guessing attempts
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10000,
    message: { error: 'TOO_MANY_ATTEMPTS', message: 'Too many login attempts, try again later' },
});


router.post('/cleanTables', loginLimiter, authenticate, cleanTables);



module.exports = router;