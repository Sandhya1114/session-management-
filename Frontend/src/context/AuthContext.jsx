// ============================================================
// src/context/AuthContext.jsx
//
// WHAT IS CONTEXT?
// React Context is a way to share state across the ENTIRE app
// without passing props through every component.
//
// WHY DO WE NEED IT FOR AUTH?
// Imagine this app structure:
//   App
//   ├── Header (needs to know if logged in → show user name or "Login")
//   ├── Sidebar (needs to know if admin → show admin links)
//   └── Main
//       └── Dashboard (needs user data)
//           └── UserCard (needs user name)
//
// WITHOUT Context: Pass user through: App→Header, App→Sidebar, App→Main→Dashboard→UserCard
// WITH Context: Any component can just call useAuth() and get user data!
//
// WHAT THIS PROVIDES:
//   - user: The logged-in user object (or null if not logged in)
//   - loading: True while checking auth status (page refresh)
//   - login(email, password): Login function
//   - logout(): Logout function
//   - register(email, password, name): Register function
// ============================================================

import React, { createContext, useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { setAccessToken, clearAccessToken } from '../utils/api';

// Create the context
// This is what other components will import and consume
export const AuthContext = createContext(null);

// ============================================================
// AuthProvider Component
// Wrap your entire app with this to make auth available everywhere
//
// Usage in main.jsx:
//   <AuthProvider>
//     <App />
//   </AuthProvider>
// ============================================================
export const AuthProvider = ({ children }) => {
  
  // Current logged-in user (null = not logged in)
  const [user, setUser] = useState(null);
  
  // True when we're checking auth on page load
  // WHY: On refresh, the app needs to check if the user was logged in
  // IMPACT: Without this, there's a flash of "not logged in" state
  //         even for valid users, which would redirect them to login!
  const [loading, setLoading] = useState(true);
  
  // ============================================================
  // CHECK AUTH ON APP LOAD (Page Refresh Handling)
  //
  // PROBLEM: On page refresh, the in-memory accessToken is GONE.
  // The user was logged in, but now the app thinks they're not!
  //
  // SOLUTION: On startup, try to get a new access token using
  // the refresh token (which survived in the httpOnly cookie).
  //
  // This runs ONCE when the app first loads.
  // ============================================================
  useEffect(() => {
    const initAuth = async () => {
      try {
        // Try to silently refresh - if user had a valid session,
        // this will succeed and they stay logged in
        const response = await api.post('/auth/refresh');
        
        if (response.data.success) {
          // Got a new access token - store it and set user
          setAccessToken(response.data.accessToken);
          setUser(response.data.user);
        }
        
      } catch (error) {
        // Refresh failed - user is not logged in (or session expired)
        // This is normal for users who haven't logged in yet
        clearAccessToken();
        setUser(null);
      } finally {
        // Whether success or fail, we're done checking
        // Set loading to false so the app renders
        setLoading(false);
      }
    };
    
    initAuth();
  }, []); // Empty array = run only once on mount
  
  // ============================================================
  // LISTEN FOR FORCE LOGOUT EVENTS
  //
  // The api.js interceptor dispatches a 'auth:logout' event
  // when the refresh token is also invalid (user fully logged out)
  // We listen here and update the state accordingly
  // ============================================================
  useEffect(() => {
    const handleForceLogout = (event) => {
      clearAccessToken();
      setUser(null);
      // The ProtectedRoute component will detect user=null and redirect to login
    };
    
    window.addEventListener('auth:logout', handleForceLogout);
    
    // Cleanup: remove listener when component unmounts
    return () => {
      window.removeEventListener('auth:logout', handleForceLogout);
    };
  }, []);
  
  // ============================================================
  // REGISTER FUNCTION
  // ============================================================
  const register = useCallback(async (email, password, name) => {
    try {
      const response = await api.post('/auth/register', { email, password, name });
      
      if (response.data.success) {
        return { success: true, message: response.data.message };
      }
      
    } catch (error) {
      // Extract error message from server response
      const message = error.response?.data?.message || 'Registration failed. Please try again.';
      return { success: false, message };
    }
  }, []);
  
  // ============================================================
  // LOGIN FUNCTION
  // ============================================================
  const login = useCallback(async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      
      if (response.data.success) {
        // Store access token in memory
        setAccessToken(response.data.accessToken);
        
        // Save user to state (triggers re-render across app)
        setUser(response.data.user);
        
        return { success: true };
      }
      
    } catch (error) {
      const message = error.response?.data?.message || 'Login failed. Please try again.';
      return { success: false, message };
    }
  }, []);
  
  // ============================================================
  // LOGOUT FUNCTION
  // ============================================================
  const logout = useCallback(async () => {
    try {
      // Tell server to revoke refresh token
      // Server will also clear the httpOnly cookie
      await api.post('/auth/logout');
    } catch (error) {
      // Even if server request fails, clear local state
      // User is "logged out" on the frontend regardless
      console.error('Logout request failed:', error);
    } finally {
      // Always clear local state, even if server request failed
      clearAccessToken();
      setUser(null);
    }
  }, []);
  
  // ============================================================
  // LOGOUT FROM ALL DEVICES
  // ============================================================
  const logoutAll = useCallback(async () => {
    try {
      await api.post('/auth/logout-all');
    } catch (error) {
      console.error('Logout-all request failed:', error);
    } finally {
      clearAccessToken();
      setUser(null);
    }
  }, []);
  
  // ============================================================
  // VALUE OBJECT
  // Everything we want to make available to other components
  // ============================================================
  const value = {
    user,           // Current user object (or null)
    loading,        // True while checking initial auth status
    isLoggedIn: !!user, // Boolean: is user logged in?
    register,       // Function to create account
    login,          // Function to login
    logout,         // Function to logout (this device)
    logoutAll,      // Function to logout (all devices)
  };
  
  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};