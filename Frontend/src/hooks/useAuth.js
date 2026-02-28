// ============================================================
// src/hooks/useAuth.js
//
// Custom hook to easily use auth in any component.
//
// BEFORE (without this hook):
//   import { useContext } from 'react';
//   import { AuthContext } from '../context/AuthContext';
//   const { user, login, logout } = useContext(AuthContext);
//
// AFTER (with this hook):
//   import { useAuth } from '../hooks/useAuth';
//   const { user, login, logout } = useAuth();
//
// Cleaner + gives a helpful error if used outside AuthProvider
// ============================================================

import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

export const useAuth = () => {
  const context = useContext(AuthContext);
  
  // Safety check: This hook must be used inside <AuthProvider>
  // If not, context will be null and give confusing errors later
  if (!context) {
    throw new Error(
      'useAuth must be used inside <AuthProvider>.\n' +
      'Make sure you wrapped your app with <AuthProvider> in main.jsx'
    );
  }
  
  return context;
};