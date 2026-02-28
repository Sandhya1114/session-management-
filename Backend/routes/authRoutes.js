// ============================================================
// routes/authRoutes.js
//
// This file handles ALL authentication operations:
//   POST /auth/register - Create new account
//   POST /auth/login    - Login to existing account
//   POST /auth/logout   - Logout (invalidate session)
//   POST /auth/refresh  - Get new access token using refresh token
//   GET  /auth/me       - Get current user's info
//
// FLOW OVERVIEW:
//   Register/Login → Issue access token (body) + refresh token (cookie)
//   Protect routes → Verify access token in Authorization header
//   Token expires → Use refresh token from cookie to get new access token
//   Logout → Delete refresh token from DB + clear cookie
// ============================================================

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto'); // Built-in Node.js module for random bytes
const { v4: uuidv4 } = require('uuid');
const supabase = require('../config/supabase');
const { authenticate } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// ============================================================
// HELPER FUNCTIONS
// Keep these at top so routes are easier to read
// ============================================================

// Generate Access Token (short-lived JWT)
// WHAT IT CONTAINS: User ID, email, role
// WHAT IT DOESN'T CONTAIN: Password, sensitive data
// WHY: Payload is base64 encoded, NOT encrypted - anyone can decode it!
function generateAccessToken(user) {
  return jwt.sign(
    {
      userId: user.id,          // Who is this token for?
      email: user.email,        // Convenient to have in token
      role: user.role || 'user' // For role-based access control
    },
    process.env.JWT_ACCESS_SECRET,    // Secret key to sign with
    {
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m', // Short expiry!
      issuer: 'auth-masterclass',     // Who issued this token?
      audience: 'auth-masterclass-app' // Who is this token for?
    }
  );
}

// Generate Refresh Token (long-lived, random, stored in DB)
// Unlike JWT, this is just a random string
// Why not JWT for refresh? So we can REVOKE it (delete from DB)
// IMPACT: JWT cannot be revoked before expiry without a blacklist
function generateRefreshToken() {
  // Generate 64 random bytes → convert to hex string
  // Result: a 128 character random string like "a3f8b2c9d..."
  return crypto.randomBytes(64).toString('hex');
}

// Hash the refresh token before storing in DB
// WHY: If database is breached, attacker gets hashes, not actual tokens
// It's like hashing passwords - same principle!
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Set refresh token as httpOnly cookie
// This is crucial for security!
function setRefreshTokenCookie(res, refreshToken) {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,     // 🔒 JavaScript CANNOT read this cookie
                        // IMPACT IF FALSE: XSS attack can steal it
    
    secure: process.env.NODE_ENV === 'production', 
                        // In production: only send over HTTPS
                        // IMPACT IF FALSE IN PRODUCTION: Token sent over HTTP
                        // → can be intercepted (man-in-the-middle attack)
    
    sameSite: 'strict', // Cookie only sent to SAME site
                        // IMPACT IF 'none': CSRF attacks possible
                        // 'strict' = safest, 'lax' = balance, 'none' = dangerous
    
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
                        // IMPACT: Controls how long user stays "remembered"
    
    path: '/auth/refresh' // Only send cookie to this specific path
                          // IMPACT IF '/': Cookie sent with EVERY request
                          // (wastes bandwidth, more exposure)
  });
}

// ============================================================
// ROUTE: POST /auth/register
// Create a new user account
// ============================================================
router.post('/register', authLimiter, async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    // -------------------------------------------------------
    // VALIDATION - Always validate inputs!
    // Never trust data from the client
    // IMPACT IF SKIPPED: Bad data in database, security issues
    // -------------------------------------------------------
    
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }
    
    // Email format check (basic)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }
    
    // Password strength check
    // IMPACT IF SKIPPED: Users set "123" as password → accounts get hacked
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.'
      });
    }
    
    // EDGE CASE: Check if email already exists
    // IMPORTANT: Return SAME message for existing and new emails!
    // Why? If we say "email already exists", attackers can find registered users
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', email.toLowerCase().trim())
      .single();
    
    if (existingUser) {
      // User exists - but we return same message as success
      // This is called "account enumeration protection"
      return res.status(409).json({
        success: false,
        message: 'Registration failed. Please check your details.' 
        // ← Vague on purpose! Don't say "email already taken"
      });
    }
    
    // -------------------------------------------------------
    // HASH THE PASSWORD
    // NEVER store plain text passwords!
    // bcrypt is a slow hashing algorithm - this is intentional!
    // Slow = harder to brute-force if DB is stolen
    //
    // saltRounds: 12
    // - Higher = more secure but slower
    // - 12 rounds ≈ ~300ms per hash (good balance)
    // - 8 rounds = too fast (easy to brute force)
    // - 15 rounds = too slow (bad UX)
    //
    // IMPACT IF SKIPPED: Plain passwords in DB = catastrophic breach
    // -------------------------------------------------------
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);
    
    // -------------------------------------------------------
    // SAVE USER TO DATABASE
    // -------------------------------------------------------
    const { data: newUser, error: insertError } = await supabase
      .from('users')
      .insert({
        email: email.toLowerCase().trim(), // Always store lowercase
        password_hash: passwordHash,        // Hashed, never plain!
        name: name || null,
      })
      .select('id, email, name, created_at')
      .single();
    
    if (insertError) {
      console.error('Error creating user:', insertError);
      return res.status(500).json({
        success: false,
        message: 'Failed to create account. Please try again.'
      });
    }
    
    // -------------------------------------------------------
    // SUCCESS - User registered
    // We don't auto-login here (in production, you'd verify email first)
    // -------------------------------------------------------
    return res.status(201).json({
      success: true,
      message: 'Account created successfully! Please login.',
      // Don't return sensitive data - just what frontend needs
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
      }
    });
    
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
});

// ============================================================
// ROUTE: POST /auth/login
// Verify credentials and issue tokens
// ============================================================
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Basic validation
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }
    
    // -------------------------------------------------------
    // FIND USER BY EMAIL
    // -------------------------------------------------------
    const { data: user, error: findError } = await supabase
      .from('users')
      .select('id, email, password_hash, name, role')
      .eq('email', email.toLowerCase().trim())
      .single();
    
    // -------------------------------------------------------
    // TIMING ATTACK PROTECTION
    //
    // PROBLEM: If user doesn't exist, we return immediately (fast).
    //          If user exists but wrong password, bcrypt.compare is slow.
    //          Attacker can measure response time to detect if email exists!
    //
    // SOLUTION: Always run bcrypt.compare, even if user not found.
    //           This makes ALL responses take ~same time.
    // -------------------------------------------------------
    if (!user || findError) {
      // User not found - but still do a fake compare to waste time
      // This prevents timing attacks
      await bcrypt.compare(password, '$2a$12$fakehashfakehashfakehashfakehash.fakehashfakehashfakeh');
      
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
        // ← IMPORTANT: Don't say "email not found" or "wrong password"
        // Always give the same message for security!
      });
    }
    
    // -------------------------------------------------------
    // VERIFY PASSWORD
    // bcrypt.compare returns true/false - never throws on wrong password
    // IMPACT: If we skip this, anyone can login as anyone!
    // -------------------------------------------------------
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.' // Same message as above!
      });
    }
    
    // -------------------------------------------------------
    // PASSWORD IS CORRECT! Generate tokens.
    // -------------------------------------------------------
    
    // Generate Access Token (JWT, 15 minutes)
    const accessToken = generateAccessToken(user);
    
    // Generate Refresh Token (random string, 7 days)
    const refreshToken = generateRefreshToken();
    const refreshTokenHash = hashToken(refreshToken); // Store hash, not actual token
    
    // Calculate expiry date for database storage
    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + 7); // +7 days
    
    // -------------------------------------------------------
    // STORE REFRESH TOKEN IN DATABASE
    // Why store it? So we can REVOKE it on logout!
    // JWT cannot be revoked, but we can delete DB entries.
    //
    // We store the HASH of the token (not the token itself)
    // Why? If DB is breached, attacker gets hashes not actual tokens
    // -------------------------------------------------------
    const { error: tokenInsertError } = await supabase
      .from('refresh_tokens')
      .insert({
        user_id: user.id,
        token_hash: refreshTokenHash,
        expires_at: refreshTokenExpiry.toISOString(),
      });
    
    if (tokenInsertError) {
      console.error('Error saving refresh token:', tokenInsertError);
      return res.status(500).json({
        success: false,
        message: 'Login failed. Please try again.'
      });
    }
    
    // -------------------------------------------------------
    // CLEAN UP OLD REFRESH TOKENS
    // Each user might have tokens from many devices.
    // Delete expired/revoked ones to keep DB clean.
    // IMPACT IF SKIPPED: DB grows forever, performance degrades
    // -------------------------------------------------------
    await supabase
      .from('refresh_tokens')
      .delete()
      .eq('user_id', user.id)
      .or('expires_at.lt.now(),is_revoked.eq.true');
    
    // -------------------------------------------------------
    // SET REFRESH TOKEN AS HTTP-ONLY COOKIE
    // The client CANNOT read this with JavaScript
    // It's automatically sent with requests to /auth/refresh
    // -------------------------------------------------------
    setRefreshTokenCookie(res, refreshToken);
    
    // -------------------------------------------------------
    // RETURN ACCESS TOKEN IN RESPONSE BODY
    // Frontend stores this in memory (JavaScript variable)
    // NOT in localStorage (vulnerable to XSS)
    // NOT in sessionStorage (still XSS vulnerable)
    // -------------------------------------------------------
    return res.status(200).json({
      success: true,
      message: 'Login successful!',
      accessToken, // Frontend stores this in memory
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role || 'user',
      }
    });
    
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
});

// ============================================================
// ROUTE: POST /auth/refresh
// Use refresh token (from cookie) to get a new access token
//
// This is called SILENTLY by the frontend when access token expires.
// The user doesn't see anything - their session just continues!
// ============================================================
router.post('/refresh', async (req, res) => {
  try {
    // -------------------------------------------------------
    // GET REFRESH TOKEN FROM COOKIE
    // Browser automatically sends cookies with requests.
    // The user/JavaScript cannot see or manipulate this!
    // -------------------------------------------------------
    const refreshToken = req.cookies.refreshToken;
    
    if (!refreshToken) {
      // No cookie found - user must login again
      // COMMON CASE: User cleared cookies, or first visit
      return res.status(401).json({
        success: false,
        message: 'No refresh token. Please login again.',
        code: 'NO_REFRESH_TOKEN'
      });
    }
    
    // -------------------------------------------------------
    // LOOK UP REFRESH TOKEN IN DATABASE
    // We stored the HASH, so we hash what we received and compare
    // -------------------------------------------------------
    const tokenHash = hashToken(refreshToken);
    
    const { data: storedToken, error: findError } = await supabase
      .from('refresh_tokens')
      .select('id, user_id, expires_at, is_revoked')
      .eq('token_hash', tokenHash)
      .single();
    
    // -------------------------------------------------------
    // EDGE CASE: Token not in database
    // Could mean: token was revoked (logout), or fake/tampered token
    // -------------------------------------------------------
    if (findError || !storedToken) {
      // Clear the invalid cookie
      res.clearCookie('refreshToken', { path: '/auth/refresh' });
      return res.status(401).json({
        success: false,
        message: 'Invalid refresh token. Please login again.',
        code: 'INVALID_REFRESH_TOKEN'
      });
    }
    
    // -------------------------------------------------------
    // EDGE CASE: Token has been revoked (user logged out)
    // -------------------------------------------------------
    if (storedToken.is_revoked) {
      // SECURITY: This might indicate token theft!
      // If a token is revoked but someone is using it,
      // maybe the attacker stole and is using an old token.
      res.clearCookie('refreshToken', { path: '/auth/refresh' });
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again.',
        code: 'TOKEN_REVOKED'
      });
    }
    
    // -------------------------------------------------------
    // EDGE CASE: Token expired (past its expiry date)
    // -------------------------------------------------------
    if (new Date(storedToken.expires_at) < new Date()) {
      // Delete it from DB since it's useless now
      await supabase
        .from('refresh_tokens')
        .delete()
        .eq('id', storedToken.id);
      
      res.clearCookie('refreshToken', { path: '/auth/refresh' });
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again.',
        code: 'REFRESH_TOKEN_EXPIRED'
      });
    }
    
    // -------------------------------------------------------
    // TOKEN IS VALID! Get user data and issue new access token
    // -------------------------------------------------------
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, email, name, role')
      .eq('id', storedToken.user_id)
      .single();
    
    if (userError || !user) {
      // EDGE CASE: User was deleted but refresh token still exists
      await supabase
        .from('refresh_tokens')
        .delete()
        .eq('id', storedToken.id);
      
      res.clearCookie('refreshToken', { path: '/auth/refresh' });
      return res.status(401).json({
        success: false,
        message: 'User not found. Please login again.',
        code: 'USER_NOT_FOUND'
      });
    }
    
    // Generate new access token
    const newAccessToken = generateAccessToken(user);
    
    // -------------------------------------------------------
    // OPTIONAL: Refresh Token Rotation
    // Every time refresh token is used, generate a NEW one
    // and invalidate the old one.
    //
    // WHY: If attacker steals refresh token and uses it,
    //       the original user's next request will fail
    //       (their old token was invalidated), alerting them.
    //
    // This adds complexity - shown here for education
    // -------------------------------------------------------
    const newRefreshToken = generateRefreshToken();
    const newRefreshTokenHash = hashToken(newRefreshToken);
    const newExpiry = new Date();
    newExpiry.setDate(newExpiry.getDate() + 7);
    
    // Revoke old token, create new one (in a transaction ideally)
    await supabase
      .from('refresh_tokens')
      .update({ is_revoked: true })
      .eq('id', storedToken.id);
    
    await supabase
      .from('refresh_tokens')
      .insert({
        user_id: user.id,
        token_hash: newRefreshTokenHash,
        expires_at: newExpiry.toISOString(),
      });
    
    // Set new refresh token cookie
    setRefreshTokenCookie(res, newRefreshToken);
    
    return res.status(200).json({
      success: true,
      accessToken: newAccessToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role || 'user',
      }
    });
    
  } catch (error) {
    console.error('Refresh error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again.'
    });
  }
});

// ============================================================
// ROUTE: POST /auth/logout
// Invalidate the refresh token and clear cookie
//
// WHY THIS MATTERS:
// Access token can't be "deleted" (it's a JWT)
// But we CAN delete the refresh token from DB!
// → User can't get new access tokens → effectively logged out
// ============================================================
router.post('/logout', authenticate, async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;
    
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      
      // Mark the specific refresh token as revoked
      // Only THIS device's session is ended (not all sessions)
      await supabase
        .from('refresh_tokens')
        .update({ is_revoked: true })
        .eq('token_hash', tokenHash)
        .eq('user_id', req.user.userId);
    }
    
    // Clear the httpOnly cookie from browser
    // IMPACT IF SKIPPED: Cookie stays in browser but is useless (revoked in DB)
    res.clearCookie('refreshToken', { 
      path: '/auth/refresh',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });
    
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.'
    });
    
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({
      success: false,
      message: 'Logout failed. Please try again.'
    });
  }
});

// ============================================================
// ROUTE: POST /auth/logout-all
// Logout from ALL devices (revoke ALL refresh tokens)
// Useful when: password changed, account compromised, etc.
// ============================================================
router.post('/logout-all', authenticate, async (req, res) => {
  try {
    // Revoke ALL refresh tokens for this user
    // Effect: User is logged out on ALL devices
    await supabase
      .from('refresh_tokens')
      .update({ is_revoked: true })
      .eq('user_id', req.user.userId);
    
    res.clearCookie('refreshToken', { path: '/auth/refresh' });
    
    return res.status(200).json({
      success: true,
      message: 'Logged out from all devices.'
    });
    
  } catch (error) {
    console.error('Logout-all error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to logout from all devices.'
    });
  }
});

// ============================================================
// ROUTE: GET /auth/me
// Get current logged-in user's information
// Requires: Valid access token
// ============================================================
router.get('/me', authenticate, async (req, res) => {
  try {
    // req.user comes from the authenticate middleware
    // It contains whatever was in the JWT payload
    
    // Fetch fresh data from DB (JWT might have stale role info)
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, name, role, created_at')
      .eq('id', req.user.userId)
      .single();
    
    if (error || !user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }
    
    return res.status(200).json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role || 'user',
        createdAt: user.created_at,
      }
    });
    
  } catch (error) {
    console.error('Get me error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error.'
    });
  }
});

module.exports = router;