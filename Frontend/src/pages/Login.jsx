// ============================================================
// src/pages/Login.jsx
// Login form - authenticates user and stores tokens
// ============================================================

import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  
  // Check where user was trying to go before being redirected to login
  // ProtectedRoute stores this in location.state.from
  const from = location.state?.from?.pathname || '/dashboard';
  
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setError('');
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.email || !formData.password) {
      setError('Please enter your email and password.');
      return;
    }
    
    setLoading(true);
    setError('');
    
    const result = await login(formData.email, formData.password);
    
    setLoading(false);
    
    if (result.success) {
      // Redirect to where user was trying to go (or dashboard)
      navigate(from, { replace: true });
      // replace: true so pressing "back" doesn't return to login
    } else {
      setError(result.message);
    }
  };
  
  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.icon}>🔐</div>
        <h1 style={styles.title}>Welcome Back</h1>
        <p style={styles.subtitle}>Sign in to your account</p>
        
        {/* Show where they'll be redirected after login */}
        {from !== '/dashboard' && (
          <div style={styles.infoBox}>
            You'll be redirected to <strong>{from}</strong> after login.
          </div>
        )}
        
        {error && (
          <div style={styles.errorBox}>
            ⚠️ {error}
          </div>
        )}
        
        <form onSubmit={handleSubmit} style={styles.form}>
          
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Email Address</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="john@example.com"
              style={styles.input}
              disabled={loading}
              autoComplete="email"
              autoFocus
            />
          </div>
          
          <div style={styles.fieldGroup}>
            <label style={styles.label}>Password</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Your password"
                style={{ ...styles.input, paddingRight: '48px', width: '100%', boxSizing: 'border-box' }}
                disabled={loading}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={styles.eyeButton}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>
          
          <button
            type="submit"
            disabled={loading}
            style={{
              ...styles.button,
              opacity: loading ? 0.7 : 1,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? '⏳ Signing in...' : 'Sign In'}
          </button>
        </form>
        
        <p style={styles.footer}>
          Don't have an account?{' '}
          <Link to="/register" style={styles.link}>Create one</Link>
        </p>
        
        {/* DEV HELPER: Show test credentials hint */}
        {import.meta.env.DEV && (
          <div style={styles.devHint}>
            <strong>Dev hint:</strong> Register first, then login with those credentials.
          </div>
        )}
      </div>
    </div>
  );
};

const styles = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    padding: '20px',
  },
  card: {
    background: 'white',
    borderRadius: '16px',
    padding: '40px',
    width: '100%',
    maxWidth: '400px',
    boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
    textAlign: 'center',
  },
  icon: { fontSize: '48px', marginBottom: '12px' },
  title: { margin: '0 0 8px', fontSize: '28px', fontWeight: '700', color: '#1a1a2e' },
  subtitle: { margin: '0 0 24px', color: '#666', fontSize: '14px' },
  infoBox: {
    background: '#ebf8ff',
    border: '1px solid #90cdf4',
    borderRadius: '8px',
    padding: '10px 16px',
    marginBottom: '16px',
    color: '#2c5282',
    fontSize: '13px',
    textAlign: 'left',
  },
  errorBox: {
    background: '#fff5f5',
    border: '1px solid #feb2b2',
    borderRadius: '8px',
    padding: '12px 16px',
    marginBottom: '16px',
    color: '#c53030',
    fontSize: '14px',
    textAlign: 'left',
  },
  form: { display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' },
  fieldGroup: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '14px', fontWeight: '600', color: '#374151' },
  input: {
    padding: '12px 16px',
    border: '2px solid #e5e7eb',
    borderRadius: '8px',
    fontSize: '16px',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
  },
  eyeButton: {
    position: 'absolute',
    right: '12px',
    top: '50%',
    transform: 'translateY(-50%)',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: '18px',
    padding: '0',
  },
  button: {
    padding: '14px',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '16px',
    fontWeight: '600',
    marginTop: '8px',
  },
  footer: { textAlign: 'center', marginTop: '24px', color: '#666', fontSize: '14px' },
  link: { color: '#667eea', fontWeight: '600', textDecoration: 'none' },
  devHint: {
    marginTop: '16px',
    padding: '10px',
    background: '#fffff0',
    border: '1px solid #f6e05e',
    borderRadius: '8px',
    fontSize: '12px',
    color: '#744210',
  },
};

export default Login;