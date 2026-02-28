// ============================================================
// src/App.jsx
//
// Main App component with React Router setup.
// This defines all the routes in our application.
// ============================================================

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
// import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Register from './pages/Register';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import { AuthProvider } from './context/AuthContext';

function App() {
  return (
    // --------------------------------------------------------
    // BrowserRouter: Enables URL-based routing
    // AuthProvider: Makes auth state available to ALL components
    // The ORDER matters: BrowserRouter must wrap AuthProvider
    // which must wrap Routes (for navigation in context to work)
    // --------------------------------------------------------
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          
          {/* PUBLIC ROUTES: Anyone can access */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          {/* PROTECTED ROUTES: Only logged-in users */}
          <Route 
            path="/dashboard" 
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } 
          />
          
          {/* ADMIN ONLY ROUTE (example) */}
          {/* <Route 
            path="/admin" 
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminPanel />
              </ProtectedRoute>
            } 
          /> */}
          
          {/* DEFAULT: Redirect to dashboard (ProtectedRoute handles auth check) */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          
          {/* 404 */}
          <Route path="*" element={
            <div style={{ textAlign: 'center', padding: '100px 20px' }}>
              <h1>404 - Page Not Found</h1>
              <p>The page you're looking for doesn't exist.</p>
              <a href="/">Go Home</a>
            </div>
          } />
          
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;