// ============================================================
// routes/protectedRoutes.js
//
// These routes can ONLY be accessed by logged-in users.
// The `authenticate` middleware verifies the JWT token.
//
// NOTICE: Every route here uses `authenticate` as middleware.
// IMPACT IF FORGOTTEN: That route is publicly accessible!
// ============================================================

const express = require('express');
const supabase = require('../config/supabase');
const { authenticate, requireRole } = require('../middleware/authMiddleware');
const { apiLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Apply rate limiting to all protected routes
router.use(apiLimiter);

// ============================================================
// GET /api/dashboard
// Any logged-in user can see this
// ============================================================
router.get('/dashboard', authenticate, async (req, res) => {
  try {
    // req.user is set by authenticate middleware
    // Contains: { userId, email, role, iat, exp }
    return res.status(200).json({
      success: true,
      message: `Welcome to your dashboard, ${req.user.email}!`,
      data: {
        userId: req.user.userId,
        role: req.user.role,
        // This is example data - in real app, fetch from DB
        stats: {
          totalPosts: 42,
          followers: 128,
          following: 64,
        }
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ============================================================
// GET /api/profile
// Get user's profile (logged-in users only)
// ============================================================
router.get('/profile', authenticate, async (req, res) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, name, role, created_at')
      .eq('id', req.user.userId) // Only get THEIR profile (not others!)
      .single();
    
    if (error || !user) {
      return res.status(404).json({ success: false, message: 'Profile not found.' });
    }
    
    return res.status(200).json({
      success: true,
      profile: user
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ============================================================
// GET /api/admin/users
// ADMIN ONLY route - shows how role-based access works
// Regular users get 403 Forbidden
// ============================================================
router.get('/admin/users', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { data: users, error } = await supabase
      .from('users')
      .select('id, email, name, role, created_at')
      .order('created_at', { ascending: false });
    
    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch users.' });
    }
    
    return res.status(200).json({
      success: true,
      users,
      totalCount: users.length
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// ============================================================
// GET /api/sessions
// See all active sessions for logged-in user
// Useful: "These devices are logged in to your account"
// ============================================================
router.get('/sessions', authenticate, async (req, res) => {
  try {
    const { data: sessions, error } = await supabase
      .from('refresh_tokens')
      .select('id, created_at, expires_at')
      .eq('user_id', req.user.userId)
      .eq('is_revoked', false)
      .gt('expires_at', new Date().toISOString()) // Only active (not expired)
      .order('created_at', { ascending: false });
    
    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch sessions.' });
    }
    
    return res.status(200).json({
      success: true,
      activeSessions: sessions,
      totalCount: sessions.length
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
});

module.exports = router;