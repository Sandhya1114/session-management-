// ============================================================
// src/utils/api.js
//
// This is one of the MOST IMPORTANT files in the frontend!
//
// WHAT IT DOES:
//   1. Creates an axios instance (configured HTTP client)
//   2. REQUEST INTERCEPTOR: Automatically attaches access token 
//      to every request header
//   3. RESPONSE INTERCEPTOR: When it gets a 401 (expired token),
//      automatically uses refresh token to get new access token,
//      then RETRIES the original request
//
// WHY THIS MATTERS:
//   Without this, you'd have to manually:
//   - Add "Authorization: Bearer TOKEN" to every request
//   - Check for 401 errors everywhere
//   - Handle token refresh everywhere
//   
//   With this: It's automatic! Set it up once, works everywhere.
//
// THE FLOW:
//   Component calls api.get('/api/dashboard')
//   → REQUEST interceptor adds token header
//   → Server responds with 401 (token expired)
//   → RESPONSE interceptor catches 401
//   → Calls POST /auth/refresh to get new token
//   → Retries original request with new token
//   → Component receives successful response (didn't know anything happened!)
// ============================================================

import axios from 'axios';

// ============================================================
// STORAGE FOR ACCESS TOKEN
//
// We store the access token in a module-level variable.
// WHY NOT localStorage: localStorage is vulnerable to XSS attacks
//   Any malicious script on your page can read localStorage
//   and steal your token!
//
// WHY MODULE VARIABLE IS BETTER:
//   - Not accessible via document, window, or localStorage
//   - Attackers can't easily steal it via XSS
//   - Goes away when page refreshes (user must re-authenticate)
//
// TRADEOFF: On page refresh, token is lost → need to use
//           refresh token to get new one (auto-handled below)
// ============================================================
let accessToken = null;

// Functions to get/set the token (used by AuthContext)
export const setAccessToken = (token) => {
  accessToken = token;
};

export const getAccessToken = () => {
  return accessToken;
};

export const clearAccessToken = () => {
  accessToken = null;
};

// ============================================================
// CREATE AXIOS INSTANCE
//
// Instead of using axios directly, we create an instance with
// default configuration. This way, we don't repeat ourselves.
// ============================================================
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  // ↑ Base URL for all requests
  // IMPACT: If wrong, all requests fail
  
  withCredentials: true,
  // ↑ CRITICAL! This tells browser to send cookies (including
  // our httpOnly refresh token cookie) with every request.
  // IMPACT IF FALSE: Refresh token never sent → can't refresh → must re-login

  timeout: 10000, // 10 second timeout
  // IMPACT: Without timeout, request hangs forever if server is down
  
  headers: {
    'Content-Type': 'application/json',
  },
});

// ============================================================
// REQUEST INTERCEPTOR
//
// Runs BEFORE every request is sent.
// Here we add the access token to the Authorization header.
//
// Without this: Every component would need to do:
//   axios.get('/api/data', { headers: { Authorization: `Bearer ${token}` } })
//
// With this: Just call api.get('/api/data') and token is added automatically!
// ============================================================
api.interceptors.request.use(
  (config) => {
    // If we have an access token, add it to the header
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    // If no token: request goes without auth header
    // The server will return 401 if the route requires auth
    
    return config;
  },
  (error) => {
    // Request setup failed (rare - usually network issues)
    return Promise.reject(error);
  }
);

// ============================================================
// RESPONSE INTERCEPTOR
//
// Runs AFTER every response is received.
// 
// KEY FEATURE: Handle 401 errors → refresh token → retry request
//
// This implements "silent token refresh":
//   - User is using the app normally
//   - Access token expires (15 min)
//   - Next request gets 401
//   - This interceptor silently gets a new token
//   - Retries the request
//   - User sees nothing! Their action just works.
// ============================================================

// Flag to prevent multiple simultaneous refresh requests
// EDGE CASE: What if 3 requests expire at the same time?
// Without this flag: 3 simultaneous refresh attempts (unnecessary!)
// With this flag: Only 1 refresh, then all 3 retry with new token
let isRefreshing = false;

// Queue of requests waiting for token refresh to complete
let refreshQueue = [];

// Process the queue - resolve or reject all waiting requests
const processQueue = (error, token = null) => {
  refreshQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  refreshQueue = []; // Clear the queue
};

api.interceptors.response.use(
  // SUCCESS: Just return the response normally
  (response) => response,
  
  // ERROR: This runs when response status is 4xx or 5xx
  async (error) => {
    const originalRequest = error.config;
    
    // -------------------------------------------------------
    // CHECK: Is this a 401 Unauthorized error?
    // AND: Have we NOT already retried this request?
    //      (_retry flag prevents infinite retry loops!)
    //
    // EDGE CASE WITHOUT _retry CHECK:
    //   Request → 401 → Refresh → Retry → 401 → Refresh → Retry...
    //   ← INFINITE LOOP! Would crash the app.
    //
    // WITH _retry CHECK:
    //   Request → 401 → Refresh → Retry → 401 → STOP (already retried)
    //   ← User redirected to login
    // -------------------------------------------------------
    if (error.response?.status === 401 && !originalRequest._retry) {
      
      // Check what specific auth error this is
      const errorCode = error.response?.data?.code;
      
      // If the error is specifically TOKEN_EXPIRED, try to refresh
      // Other 401 errors (invalid token, no token) should NOT trigger refresh
      if (errorCode === 'TOKEN_EXPIRED') {
        
        // -------------------------------------------------------
        // HANDLE CONCURRENT REQUESTS
        // If we're already refreshing, queue this request to wait
        // -------------------------------------------------------
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            refreshQueue.push({ resolve, reject });
          }).then((token) => {
            // Got new token from the refresh that was already happening
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest); // Retry with new token
          }).catch((err) => {
            return Promise.reject(err);
          });
        }
        
        // Mark request as "already retried" to prevent loops
        originalRequest._retry = true;
        isRefreshing = true;
        
        try {
          // -------------------------------------------------------
          // CALL REFRESH ENDPOINT
          // The browser automatically sends the httpOnly refresh token
          // cookie with this request (because of withCredentials: true)
          // -------------------------------------------------------
          const refreshResponse = await axios.post(
            `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/auth/refresh`,
            {},
            { withCredentials: true } // Important: send cookie!
          );
          
          const newAccessToken = refreshResponse.data.accessToken;
          
          // Store the new access token in memory
          setAccessToken(newAccessToken);
          
          // Update the Authorization header for the original request
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          
          // Resolve all queued requests with the new token
          processQueue(null, newAccessToken);
          
          // Retry the original request that failed
          return api(originalRequest);
          
        } catch (refreshError) {
          // -------------------------------------------------------
          // REFRESH FAILED
          // This means the refresh token is also invalid/expired.
          // User must login again.
          // -------------------------------------------------------
          
          // Reject all queued requests
          processQueue(refreshError, null);
          
          // Clear the stored token
          clearAccessToken();
          
          // Dispatch an event to tell the app the user is logged out
          // Components can listen for this event to redirect to login
          window.dispatchEvent(new CustomEvent('auth:logout', {
            detail: { reason: 'Session expired. Please login again.' }
          }));
          
          return Promise.reject(refreshError);
          
        } finally {
          isRefreshing = false;
        }
      }
    }
    
    // For all other errors, just reject normally
    return Promise.reject(error);
  }
);

export default api;