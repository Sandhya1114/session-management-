// ============================================================
// server.js - Main Express Server
//
// This is the entry point of our backend.
// It sets up all the middleware and routes.
//
// HOW TO RUN:
//   npm install
//   cp .env.example .env    (fill in your values)
//   npm run dev
// ============================================================

require('dotenv').config(); // Load .env variables FIRST, before anything else!

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

// Import routes
const authRoutes = require('./routes/authRoutes');
const protectedRoutes = require('./routes/protectedRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// ============================================================
// MIDDLEWARE SETUP (ORDER MATTERS!)
// ============================================================

// -------------------------------------------------------
// 1. CORS - Cross-Origin Resource Sharing
//
// WHAT: Controls which websites can make requests to our API
// WHY: Browser security - by default, websites can't make
//      requests to different domains
//
// Example: Frontend at localhost:5173 wants to talk to
//          backend at localhost:5000 → different ports = CORS needed
//
// IMPACT IF WRONG:
//   - Too loose (origin: '*'): Any website can use your API
//   - Too strict: Your own frontend can't make requests!
// -------------------------------------------------------
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  // ↑ Only allow requests from our frontend
  
  credentials: true,
  // ↑ CRITICAL: Must be true to allow cookies!
  // Without this, the browser won't send httpOnly cookies
  // IMPACT: Refresh token in cookie won't be sent to server
  
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  // Allowed HTTP methods
  
  allowedHeaders: ['Content-Type', 'Authorization'],
  // ↑ Must include 'Authorization' for JWT tokens in headers
  // IMPACT: Without this, client can't send token in header
  
  exposedHeaders: ['set-cookie'],
  // Allow client to see set-cookie header (for debugging)
}));

// -------------------------------------------------------
// 2. Cookie Parser
// Parses cookies from incoming requests
// Needed to read the refresh token from httpOnly cookie
// IMPACT IF MISSING: req.cookies will be undefined everywhere
// -------------------------------------------------------
app.use(cookieParser());

// -------------------------------------------------------
// 3. Body Parser
// Parses JSON from request body (req.body)
// IMPACT IF MISSING: req.body will be undefined
// -------------------------------------------------------
app.use(express.json({ 
  limit: '10kb' // Limit request size to prevent DoS attacks
                // IMPACT: Very large requests are rejected
}));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// -------------------------------------------------------
// 4. Security Headers (minimal version)
// In production, use the 'helmet' package for comprehensive security headers
// -------------------------------------------------------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // ↑ Prevents MIME type sniffing attacks
  
  res.setHeader('X-Frame-Options', 'DENY');
  // ↑ Prevents your site being embedded in iframes (clickjacking)
  
  res.setHeader('X-XSS-Protection', '1; mode=block');
  // ↑ Basic XSS protection for older browsers
  
  next();
});

// ============================================================
// ROUTES
// ============================================================

// Health check route - useful to test if server is running
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    message: 'Auth Masterclass Server is running!'
  });
});

// Auth routes: /auth/register, /auth/login, /auth/logout, etc.
app.use('/auth', authRoutes);

// Protected API routes: /api/dashboard, /api/profile, etc.
app.use('/api', protectedRoutes);

// ============================================================
// ERROR HANDLING
// ============================================================

// 404 Handler - Route not found
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.path} not found.`
  });
});

// Global Error Handler
// This catches any error thrown with next(error) in routes
// IMPORTANT: Must have 4 parameters (err, req, res, next) to work!
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  
  // Don't expose internal errors to client in production
  const message = process.env.NODE_ENV === 'production' 
    ? 'Internal server error'
    : err.message;
  
  res.status(err.status || 500).json({
    success: false,
    message
  });
});

// ============================================================
// START SERVER
// ============================================================
app.listen(PORT, () => {
  console.log(`\n🚀 Auth Masterclass Server running!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Health:  http://localhost:${PORT}/health`);
  console.log(`   Mode:    ${process.env.NODE_ENV || 'development'}`);
  console.log(`\n📋 Available routes:`);
  console.log(`   POST /auth/register`);
  console.log(`   POST /auth/login`);
  console.log(`   POST /auth/logout`);
  console.log(`   POST /auth/logout-all`);
  console.log(`   POST /auth/refresh`);
  console.log(`   GET  /auth/me`);
  console.log(`   GET  /api/dashboard`);
  console.log(`   GET  /api/profile`);
  console.log(`   GET  /api/sessions`);
  console.log(`\n`);
});

module.exports = app;