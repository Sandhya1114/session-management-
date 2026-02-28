// ============================================================
// middleware/rateLimiter.js
//
// WHAT IS RATE LIMITING?
// It limits how many requests one person can make in a time window.
//
// WHY DO WE NEED IT?
// Without it, a hacker can try MILLIONS of passwords (brute force attack):
//   - Try "password1" → fail
//   - Try "password2" → fail  
//   - Try "letmein" → SUCCESS (if user has weak password)
//
// WITH rate limiting:
//   - Try "password1" → fail
//   - Try "password2" → fail
//   - Try "password3" → fail
//   - Try "password4" → fail
//   - Try "password5" → BLOCKED for 15 minutes
//   ← Hacker gives up, account stays safe
//
// IMPACT IF MISSING: Accounts can be compromised by brute force
// ============================================================

const rateLimit = require('express-rate-limit');

// Strict limiter for auth routes (login, register)
// These are the most sensitive - attackers target these
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute window
  max: 5,                    // Max 5 attempts per window
  
  // What to tell the user when they're blocked
  message: {
    success: false,
    message: 'Too many attempts. Please wait 15 minutes before trying again.',
    // IMPORTANT: Don't say "wrong password" - that helps attackers
    // know which emails exist in your system
  },
  
  // Add headers so client knows their limit status
  standardHeaders: true,   // X-RateLimit-Limit, X-RateLimit-Remaining
  legacyHeaders: false,    // Don't use old X-RateLimit headers
  
  // How to identify the "same person"
  // By default uses IP address
  // IMPACT: VPN users or shared networks might get blocked together
  keyGenerator: (req) => {
    // Use IP + email combination for login (more precise)
    // This way, one IP can try 5 accounts, not just 5 total
    if (req.body && req.body.email) {
      return `${req.ip}-${req.body.email.toLowerCase()}`;
    }
    return req.ip;
  },
  
  // Skip rate limiting in development (so we can test easily)
  skip: (req) => {
    return process.env.NODE_ENV === 'development' && 
           process.env.SKIP_RATE_LIMIT === 'true';
  }
});

// More lenient limiter for general API routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,                  // 100 requests per window (less strict)
  message: {
    success: false,
    message: 'Too many requests. Please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = { authLimiter, apiLimiter };