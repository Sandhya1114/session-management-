// ============================================================
// src/pages/Dashboard.jsx
//
// This is a PROTECTED page - only logged-in users see it.
// ProtectedRoute wraps it in App.jsx.
//
// Shows:
//   - User info from auth context
//   - How to make authenticated API calls
//   - Active sessions
//   - Logout functionality
// ============================================================

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import api from '../utils/api';

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, logout, logoutAll } = useAuth();
  
  const [dashboardData, setDashboardData] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [logoutLoading, setLogoutLoading] = useState(false);
  
  // ============================================================
  // FETCH PROTECTED DATA
  //
  // Notice: We just call api.get() without manually adding tokens!
  // The REQUEST interceptor in api.js adds the token automatically.
  // If token expires, RESPONSE interceptor refreshes it automatically.
  // ============================================================
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        
        // Make authenticated API calls
        // Token is automatically attached by the interceptor!
        const [dashboardRes, sessionsRes] = await Promise.all([
          api.get('/api/dashboard'),
          api.get('/api/sessions'),
        ]);
        
        setDashboardData(dashboardRes.data.data);
        setSessions(sessionsRes.data.activeSessions || []);
        
      } catch (err) {
        setError('Failed to load dashboard data. Please refresh.');
        console.error('Dashboard error:', err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, []);
  
  const handleLogout = async () => {
    setLogoutLoading(true);
    await logout();
    navigate('/login');
  };
  
  const handleLogoutAll = async () => {
    if (window.confirm('This will log you out from ALL devices. Continue?')) {
      setLogoutLoading(true);
      await logoutAll();
      navigate('/login');
    }
  };
  
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <p>⏳ Loading your dashboard...</p>
      </div>
    );
  }
  
  return (
    <div style={styles.container}>
      
      {/* HEADER */}
      <div style={styles.header}>
        <div>
          <h1 style={styles.greeting}>
            Hello, {user?.name || user?.email?.split('@')[0]}! 👋
          </h1>
          <p style={styles.subGreeting}>Welcome to your secure dashboard</p>
        </div>
        <div style={styles.headerActions}>
          <button
            onClick={handleLogout}
            disabled={logoutLoading}
            style={styles.logoutBtn}
          >
            {logoutLoading ? 'Logging out...' : '🚪 Logout'}
          </button>
        </div>
      </div>
      
      {/* ERROR */}
      {error && (
        <div style={styles.errorBox}>{error}</div>
      )}
      
      {/* USER INFO CARD */}
      <div style={styles.grid}>
        
        <div style={styles.card}>
          <h2 style={styles.cardTitle}>👤 Your Account</h2>
          <div style={styles.infoList}>
            <div style={styles.infoRow}>
              <span style={styles.infoLabel}>Email</span>
              <span style={styles.infoValue}>{user?.email}</span>
            </div>
            <div style={styles.infoRow}>
              <span style={styles.infoLabel}>Name</span>
              <span style={styles.infoValue}>{user?.name || 'Not set'}</span>
            </div>
            <div style={styles.infoRow}>
              <span style={styles.infoLabel}>Role</span>
              <span style={{
                ...styles.badge,
                background: user?.role === 'admin' ? '#fed7aa' : '#dbeafe',
                color: user?.role === 'admin' ? '#92400e' : '#1e40af',
              }}>
                {user?.role || 'user'}
              </span>
            </div>
            <div style={styles.infoRow}>
              <span style={styles.infoLabel}>User ID</span>
              <span style={{...styles.infoValue, fontSize: '12px', fontFamily: 'monospace'}}>
                {user?.id}
              </span>
            </div>
          </div>
        </div>
        
        {/* STATS CARD */}
        {dashboardData && (
          <div style={styles.card}>
            <h2 style={styles.cardTitle}>📊 Your Stats</h2>
            <div style={styles.statsGrid}>
              <div style={styles.statItem}>
                <span style={styles.statNumber}>{dashboardData.stats?.totalPosts}</span>
                <span style={styles.statLabel}>Posts</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statNumber}>{dashboardData.stats?.followers}</span>
                <span style={styles.statLabel}>Followers</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statNumber}>{dashboardData.stats?.following}</span>
                <span style={styles.statLabel}>Following</span>
              </div>
            </div>
          </div>
        )}
        
        {/* SESSIONS CARD */}
        <div style={styles.card}>
          <h2 style={styles.cardTitle}>🖥️ Active Sessions ({sessions.length})</h2>
          <p style={{ color: '#666', fontSize: '13px', marginBottom: '12px' }}>
            These are all the devices currently logged into your account.
          </p>
          {sessions.length === 0 ? (
            <p style={{ color: '#999', fontStyle: 'italic' }}>No active sessions found.</p>
          ) : (
            sessions.map((session, index) => (
              <div key={session.id} style={styles.sessionItem}>
                <div>
                  <div style={{ fontWeight: '600', fontSize: '14px' }}>
                    {index === 0 ? '📱 Current Session' : `💻 Session ${index + 1}`}
                  </div>
                  <div style={{ color: '#666', fontSize: '12px' }}>
                    Started: {new Date(session.created_at).toLocaleString()}
                  </div>
                  <div style={{ color: '#666', fontSize: '12px' }}>
                    Expires: {new Date(session.expires_at).toLocaleString()}
                  </div>
                </div>
                {index === 0 && (
                  <span style={{ ...styles.badge, background: '#d1fae5', color: '#065f46' }}>
                    Active
                  </span>
                )}
              </div>
            ))
          )}
          <button
            onClick={handleLogoutAll}
            disabled={logoutLoading}
            style={styles.dangerBtn}
          >
            🚫 Logout from All Devices
          </button>
        </div>
        
        {/* HOW IT WORKS CARD */}
        <div style={styles.card}>
          <h2 style={styles.cardTitle}>🔑 Token Info</h2>
          <div style={styles.tokenInfo}>
            <div style={styles.tokenRow}>
              <span>✅</span>
              <span>Access token stored in <strong>memory</strong> (invisible to hackers)</span>
            </div>
            <div style={styles.tokenRow}>
              <span>🍪</span>
              <span>Refresh token in <strong>httpOnly cookie</strong> (JS cannot read)</span>
            </div>
            <div style={styles.tokenRow}>
              <span>⏱️</span>
              <span>Access token auto-refreshes every <strong>15 minutes</strong></span>
            </div>
            <div style={styles.tokenRow}>
              <span>🔄</span>
              <span>Refresh happens <strong>silently</strong> - you won't notice!</span>
            </div>
            <div style={styles.tokenRow}>
              <span>🚪</span>
              <span>Logout <strong>revokes</strong> refresh token in database</span>
            </div>
          </div>
        </div>
        
      </div>
    </div>
  );
};

const styles = {
  loadingContainer: {
    display: 'flex', justifyContent: 'center', alignItems: 'center',
    height: '100vh', fontSize: '18px', color: '#666',
  },
  container: {
    minHeight: '100vh',
    background: '#f7f8fa',
    padding: '24px',
    maxWidth: '900px',
    margin: '0 auto',
  },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: '32px', flexWrap: 'wrap', gap: '12px',
  },
  greeting: { margin: '0 0 4px', fontSize: '28px', fontWeight: '700', color: '#1a1a2e' },
  subGreeting: { margin: 0, color: '#666', fontSize: '14px' },
  headerActions: { display: 'flex', gap: '10px' },
  grid: { display: 'grid', gap: '20px', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' },
  card: {
    background: 'white', borderRadius: '12px', padding: '24px',
    boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
  },
  cardTitle: { margin: '0 0 16px', fontSize: '18px', fontWeight: '700', color: '#1a1a2e' },
  infoList: { display: 'flex', flexDirection: 'column', gap: '12px' },
  infoRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  infoLabel: { fontSize: '14px', color: '#666', fontWeight: '500' },
  infoValue: { fontSize: '14px', color: '#1a1a2e', fontWeight: '600', textAlign: 'right', maxWidth: '200px', wordBreak: 'break-all' },
  badge: { padding: '4px 10px', borderRadius: '99px', fontSize: '12px', fontWeight: '600' },
  statsGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', textAlign: 'center' },
  statItem: { display: 'flex', flexDirection: 'column', gap: '4px' },
  statNumber: { fontSize: '32px', fontWeight: '800', color: '#667eea' },
  statLabel: { fontSize: '13px', color: '#666' },
  sessionItem: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    padding: '12px', background: '#f7f8fa', borderRadius: '8px', marginBottom: '8px',
  },
  tokenInfo: { display: 'flex', flexDirection: 'column', gap: '10px' },
  tokenRow: { display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13px', color: '#444' },
  logoutBtn: {
    padding: '10px 20px', background: '#f7f8fa', border: '2px solid #e5e7eb',
    borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: 'pointer', color: '#374151',
  },
  dangerBtn: {
    marginTop: '16px', padding: '10px 16px', background: '#fff5f5',
    border: '1px solid #feb2b2', borderRadius: '8px', color: '#c53030',
    fontSize: '13px', fontWeight: '600', cursor: 'pointer', width: '100%',
  },
  errorBox: {
    background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: '8px',
    padding: '12px 16px', marginBottom: '20px', color: '#c53030',
  },
};

export default Dashboard;