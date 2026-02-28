// ============================================================
// middleware/authMiddleware.js
//
// WHAT IS MIDDLEWARE?
// It's code that runs BETWEEN the request arriving and the 
// route handler running. Think of it as a security guard.
//
// Request → [authMiddleware] → Route Handler
//
// This middleware checks: "Does this person have a valid token?"
// If YES: Let them through
// If NO: Return 401 Unauthorized error
//
// USAGE: Add to any route you want to protect
//   router.get('/profile', authenticate, getProfile)
//                          ^^^^^^^^^^^^ this is the middleware
//
// IMPACT IF MISSING FROM A ROUTE: Anyone (no login needed)
//   can access that route and see/modify protected data
// ============================================================

const jwt = require('jsonwebtoken');

const authenticate = (req, res, next) => {
  try {
    // --------------------------------------------------------
    // STEP 1: Get the token from the request
    //
    // Client sends token in header like:
    //   Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
    //
    // We split on space to get just the token part
    // --------------------------------------------------------
    const authHeader = req.headers.authorization;
    
    if (!authHeader) {
      // No Authorization header at all
      return res.status(401).json({
        success: false,
        message: 'Access denied. No token provided.',
        // EDGE CASE: Client forgot to attach the token
        // Frontend should redirect to login
        code: 'NO_TOKEN'
      });
    }
    
    if (!authHeader.startsWith('Bearer ')) {
      // Header exists but wrong format
      // EDGE CASE: Developer mistake - wrong header format
      return res.status(401).json({
        success: false,
        message: 'Access denied. Invalid token format. Use: Bearer <token>',
        code: 'INVALID_TOKEN_FORMAT'
      });
    }
    
    // Extract token: "Bearer eyJ..." → "eyJ..."
    const token = authHeader.split(' ')[1];
    
    if (!token || token.trim() === '') {
      // "Bearer " with nothing after it
      return res.status(401).json({
        success: false,
        message: 'Access denied. Empty token.',
        code: 'EMPTY_TOKEN'
      });
    }

    // --------------------------------------------------------
    // STEP 2: Verify the token
    //
    // jwt.verify() does TWO things:
    //   1. Checks the SIGNATURE (was it signed with our secret?)
    //      → Prevents fake tokens
    //   2. Checks EXPIRY (is exp in the future?)
    //      → Prevents old stolen tokens from working
    //
    // If EITHER check fails, it throws an error
    // --------------------------------------------------------
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    
    // --------------------------------------------------------
    // STEP 3: Attach user data to request
    //
    // Now route handlers can use req.user to know who is logged in
    // Example: req.user.userId, req.user.email
    // --------------------------------------------------------
    req.user = decoded;
    
    // --------------------------------------------------------
    // STEP 4: Call next() to continue to the route handler
    // Without next(), the request hangs forever!
    // --------------------------------------------------------
    next();
    
  } catch (error) {
    // --------------------------------------------------------
    // Handle specific JWT errors
    // Each error type tells us something different
    // --------------------------------------------------------
    
    if (error.name === 'TokenExpiredError') {
      // Token was valid but expired
      // COMMON CASE: Happens after 15 minutes
      // Frontend should: Use refresh token to get new access token
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please refresh your session.',
        code: 'TOKEN_EXPIRED'
        // ⚠️ Frontend checks for this specific code to trigger token refresh!
      });
    }
    
    if (error.name === 'JsonWebTokenError') {
      // Token is malformed or signature doesn't match
      // COULD MEAN: Tampered token, wrong secret used, corrupted data
      return res.status(401).json({
        success: false,
        message: 'Invalid token. Please login again.',
        code: 'INVALID_TOKEN'
      });
    }
    
    if (error.name === 'NotBeforeError') {
      // Token used before its "nbf" (not before) claim
      // RARE: Happens if server clocks are out of sync
      return res.status(401).json({
        success: false,
        message: 'Token not yet valid.',
        code: 'TOKEN_NOT_BEFORE'
      });
    }
    
    // Unknown error
    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Authentication error. Please try again.',
      code: 'AUTH_ERROR'
    });
  }
};

// ============================================================
// OPTIONAL: Role-based middleware
// Some routes should only be for admins, not regular users
//
// Usage: router.delete('/user/:id', authenticate, requireRole('admin'), deleteUser)
// ============================================================
const requireRole = (role) => {
  return (req, res, next) => {
    // authenticate middleware must run first (adds req.user)
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
        code: 'NOT_AUTHENTICATED'
      });
    }
    
    if (req.user.role !== role) {
      // User is logged in but doesn't have required role
      // IMPACT IF MISSING: Any logged-in user could do admin actions!
      return res.status(403).json({
        success: false,
        message: `Access denied. Requires ${role} role.`,
        code: 'INSUFFICIENT_ROLE'
        // 403 = Forbidden (different from 401 = Unauthorized)
        // 401: Not logged in
        // 403: Logged in but not allowed
      });
    }
    
    next();
  };
};

module.exports = { authenticate, requireRole };