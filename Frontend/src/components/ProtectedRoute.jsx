// ============================================================
// src/components/ProtectedRoute.jsx
//
// WHAT IS THIS?
// A wrapper component that protects pages from non-logged-in users.
//
// HOW IT WORKS:
//   If user IS logged in → show the page (children)
//   If user is NOT logged in → redirect to /login
//   If still loading → show a loading spinner (prevents flash redirect)
//
// USAGE in App.jsx:
//   <Route path="/dashboard" element={
//     <ProtectedRoute>
//       <Dashboard />
//     </ProtectedRoute>
//   } />
//
// IMPACT IF MISSING: Anyone can navigate to /dashboard directly!
// They won't have auth tokens, but they'd see the page briefly
// or get confusing errors from failed API calls.
// ============================================================

import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const ProtectedRoute = ({ children, requiredRole = null }) => {
  const { user, loading, isLoggedIn } = useAuth();
  const location = useLocation();
  
  // -------------------------------------------------------
  // EDGE CASE: App is still checking if user was logged in
  // (This happens on page refresh while calling /auth/refresh)
  //
  // WITHOUT THIS CHECK:
  //   Page loads → loading=true, user=null → redirect to login
  //   → /auth/refresh succeeds → now logged in → redirected back
  //   = Bad UX (unnecessary redirect flash)
  //
  // WITH THIS CHECK:
  //   Page loads → show spinner while loading
  //   → Auth check completes → if logged in, show page
  //   = Smooth experience!
  // -------------------------------------------------------
  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="spinner" />
          <p>Checking your session...</p>
        </div>
      </div>
    );
  }
  
  // -------------------------------------------------------
  // USER NOT LOGGED IN: Redirect to login
  //
  // We pass `state: { from: location }` so after login,
  // we can redirect back to the page they were trying to visit
  //
  // Example: User tries to go to /dashboard
  //   → Redirected to /login?from=/dashboard
  //   → User logs in
  //   → Redirected to /dashboard (where they wanted to go!)
  //
  // Replace: true means /login won't be in browser history
  // (so pressing back doesn't loop back to protected page)
  // -------------------------------------------------------
  if (!isLoggedIn) {
    return (
      <Navigate 
        to="/login" 
        state={{ from: location }} // Remember where user was going
        replace          // Don't add /login to browser history
      />
    );
  }
  
  // -------------------------------------------------------
  // ROLE CHECK: If this route requires a specific role
  // Example: Admin-only pages
  // -------------------------------------------------------
  if (requiredRole && user.role !== requiredRole) {
    // User is logged in but wrong role
    return (
      <Navigate 
        to="/unauthorized" // Or "/" or "/dashboard"
        replace 
      />
    );
  }
  
  // All checks passed! Show the protected content
  return children;
};

export default ProtectedRoute;