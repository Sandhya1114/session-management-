
## What You Will Learn
1. **User Authentication** - Register, Login, Logout
2. **JWT Tokens** - What they are, how they work, access vs refresh tokens
3. **Session Management** - Keeping users logged in safely
4. **Cookies** - How to store tokens securely
5. **Edge Cases** - Every situation that can go wrong

---

## 📁 Project Structure

```
auth-masterclass/
│
├── backend/                   ← Express.js Server
│   ├── server.js              ← Main entry point
│   ├── config/
│   │   └── supabase.js        ← Supabase database connection
│   ├── middleware/
│   │   ├── authMiddleware.js  ← Protect routes (verify JWT)
│   │   └── rateLimiter.js     ← Prevent brute force attacks
│   └── routes/
│       ├── authRoutes.js      ← /register, /login, /logout, /refresh
│       └── protectedRoutes.js ← Routes only logged-in users can access
│
├── frontend/                  ← React App
│   └── src/
│       ├── context/
│       │   └── AuthContext.jsx   ← Global auth state (who is logged in?)
│       ├── hooks/
│       │   └── useAuth.js        ← Easy way to use auth anywhere
│       ├── utils/
│       │   └── api.js            ← Axios setup with token auto-attach
│       ├── components/
│       │   └── ProtectedRoute.jsx ← Block pages for non-logged-in users
│       └── pages/
│           ├── Register.jsx
│           ├── Login.jsx
│           └── Dashboard.jsx     ← Only logged-in users see this
│
└── README.md                  ← You are here!
```


What is a Session?
Session = "Server remembers who you are between requests"
Think of it like this:
HTTP is STATELESS meaning:
Request 1: Server responds → immediately FORGETS you
Request 2: Server has NO IDEA who you are
Request 3: Server has NO IDEA who you are

Session SOLVES this:
Request 1: Login → Server creates a "memory" of you
Request 2: You send proof → Server remembers you
Request 3: You send proof → Server remembers you

Two Ways to Do Sessions
Way 1 — Traditional Session (Old Way)
User logs in
↓
Server creates a session ID → stores it in DATABASE
↓
Sends session ID to browser in a cookie
↓
Every request → browser sends cookie → server looks up DB → finds user
↓
PROBLEM: Every request hits the database to check session
         If 1 million users → 1 million DB lookups per request!
Way 2 — JWT Session (Modern Way — What WE Used)
User logs in
↓
Server creates JWT token → NO database storage needed
↓
Sends JWT to browser
↓
Every request → browser sends JWT → server just VERIFIES signature
↓
No database lookup needed! Token contains all user info.

Where Did WE Use Session?
We actually used BOTH approaches combined!
Access Token = Stateless Session
javascript// authRoutes.js - generateAccessToken()
function generateAccessToken(user) {
  return jwt.sign(
    {
      userId: user.id,    // ← User info INSIDE the token
      email: user.email,  // ← No DB lookup needed!
      role: user.role
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );
}
```
```
This IS a session — but stored in the TOKEN itself
Server doesn't remember anything
Token carries the "memory"
Refresh Token = Stateful Session (Traditional Style)
javascript// authRoutes.js - /login route
await supabase
  .from('refresh_tokens')  // ← Stored in DATABASE
  .insert({
    user_id: user.id,
    token_hash: refreshTokenHash,  // ← Server "remembers" this token
    expires_at: refreshTokenExpiry,
  });
```
```
This IS a traditional session!
Server stores it in database
Can be revoked (logout)
Can see all active sessions
```

### The refresh_tokens Table = Session Table
```
Each row in refresh_tokens = one active session

user_id  | token_hash | expires_at  | is_revoked
---------|------------|-------------|------------
abc-123  | x9f2a...   | 7 days      | false   ← Phone session
abc-123  | k3m7b...   | 7 days      | false   ← Laptop session
abc-123  | p8n4c...   | 7 days      | true    ← Old session (logged out)
Session Management Routes We Built
javascript// See all active sessions
GET /api/sessions  
// → Shows user all devices logged in (that's session MANAGEMENT!)

// Logout this device
POST /auth/logout
// → Marks one session as revoked (is_revoked = true)

// Logout ALL devices  
POST /auth/logout-all
// → Marks ALL sessions as revoked
// → Person must login again on every device
Dashboard Shows Sessions
javascript// Dashboard.jsx
const sessionsRes = await api.get('/api/sessions');
setSessions(sessionsRes.data.activeSessions);

// This shows:
// 📱 Current Session - Started: Feb 28, 2026
// 💻 Session 2      - Started: Feb 27, 2026
```

---

## Simple Summary
```
SESSION = Server knowing who you are between requests

We used it in 2 ways:

1. ACCESS TOKEN (JWT)
   → Stateless session
   → Info stored IN the token
   → No DB needed to verify
   → Lives 15 minutes
   → Stored in memory (JavaScript variable)

2. REFRESH TOKEN
   → Stateful session (traditional)
   → Stored in DATABASE (refresh_tokens table)
   → Can be revoked on logout
   → Lives 7 days
   → Stored in httpOnly cookie

Together = User stays "logged in" seamlessly!
```

---

## Visual Flow
```
LOGIN
  ↓
Create JWT (15min)     → This is your SHORT session
Create Refresh Token   → This is your LONG session (stored in DB)
  ↓
After 15 min...
  ↓
JWT expires → Use Refresh Token → Get new JWT
  ↓
This is SESSION MANAGEMENT — keeping you logged in silently!
  ↓
After 7 days OR logout...
  ↓
Refresh Token revoked in DB → Session DESTROYED → Must login again
---

## 🧠 Core Concepts (Read This First!)

### What is JWT (JSON Web Token)?
```
JWT = A special string that PROVES who you are.

Structure: xxxxx.yyyyy.zzzzz
           HEADER.PAYLOAD.SIGNATURE

- Header: Says what algorithm was used
- Payload: Contains user info (userId, email, role)
- Signature: Proves nobody tampered with it

Example decoded payload:
{
  "userId": "123",
  "email": "john@example.com",
  "iat": 1700000000,   ← issued at (when created)
  "exp": 1700003600    ← expires at (1 hour later)
}

⚠️ IMPORTANT: JWT payload is NOT secret! Anyone can decode it.
   The SIGNATURE just proves it wasn't modified.
   NEVER put passwords in JWT!
```

### Access Token vs Refresh Token
```
ACCESS TOKEN:
- Short-lived (15 minutes)
- Used to access protected routes
- If stolen, damage is limited (expires soon)
- Stored in memory (JavaScript variable)

REFRESH TOKEN:
- Long-lived (7 days)  
- Used ONLY to get a new access token
- If stolen, attacker can stay logged in for 7 days
- Stored in httpOnly Cookie (JavaScript CANNOT read it)
  → This is the key security feature!

FLOW:
Login → Get access token + refresh token
↓
Access token expires after 15 min
↓
Use refresh token to silently get new access token
↓
User never notices, they stay "logged in"
↓
After 7 days, refresh token expires → must login again
```

### What is httpOnly Cookie?
```
Normal Cookie: document.cookie can read it
              ← JavaScript can steal it (XSS attack)

httpOnly Cookie: Browser BLOCKS JavaScript from reading it
                ← Even if attacker runs JS on your site,
                   they CANNOT steal the refresh token!

This is why we store refresh token in httpOnly cookie,
and access token in memory (not localStorage!).
```

### Why NOT localStorage for tokens?
```
localStorage:
✗ Any JavaScript on the page can read it
✗ XSS attack → attacker reads your token → game over
✗ NOT secure for tokens

Memory (JavaScript variable):
✓ Gone when tab closes (user must login again - acceptable)
✓ XSS attack cannot steal it easily
✓ Secure

httpOnly Cookie:
✓ Browser protects it from ALL JavaScript
✓ Most secure option
✓ Use for refresh tokens
```

---

## 🔄 Complete Auth Flow Diagram

```
REGISTER:
User fills form → POST /auth/register
→ Validate email/password
→ Hash password with bcrypt (NEVER store plain password!)
→ Save to Supabase
→ Return success (don't auto-login, force email verify in production)

LOGIN:
User fills form → POST /auth/login
→ Find user by email
→ Compare password with bcrypt
→ Generate Access Token (15 min, JWT)
→ Generate Refresh Token (7 days, random string, hashed in DB)
→ Set Refresh Token in httpOnly cookie
→ Return Access Token in response body
→ Frontend stores Access Token in memory

ACCESSING PROTECTED ROUTE:
Frontend sends request → Attach Access Token in Authorization header
→ Server verifies JWT signature
→ Server checks token not expired
→ Allow access to route

TOKEN REFRESH (Silent):
Access Token expires → Frontend detects 401 error
→ Send POST /auth/refresh (refresh token in cookie auto-attached)
→ Server reads httpOnly cookie
→ Verify refresh token hash in database
→ Check not expired, not revoked
→ Generate new Access Token
→ Return new Access Token
→ Frontend retries original request automatically

LOGOUT:
User clicks logout → POST /auth/logout
→ Server marks refresh token as revoked in DB
→ Clear httpOnly cookie
→ Frontend clears memory variable
→ User is logged out everywhere (this session)
```
























# 🚨 Edge Cases & What Breaks If You Miss Them

This file covers every edge case handled in this project.
Use this as a checklist when building real apps!

---

## 🔐 Authentication Edge Cases

### 1. Email Already Registered
**Location:** backend/routes/authRoutes.js → /register
**What We Do:** Return vague message "Registration failed. Please check your details."
**Why Vague?** If we say "Email already taken", attackers can discover which emails are registered (account enumeration attack)
**Impact If Missed:** Attackers can find out which users are on your platform

### 2. Timing Attacks on Login
**Location:** backend/routes/authRoutes.js → /login
**What We Do:** Always run bcrypt.compare even when user doesn't exist
**Why?** If we return immediately when user not found (fast response) vs wrong password (slow bcrypt), attackers can TIME the response to know if email exists
**Impact If Missed:** Attackers can detect valid email addresses

### 3. Weak Passwords
**Location:** backend/routes/authRoutes.js → /register (server), frontend/src/pages/Register.jsx (client)
**What We Do:** Require 8+ characters, validate on both ends
**Impact If Missed:** Users set "123" or "password" → accounts get hacked easily

### 4. SQL Injection / Input Validation
**Location:** backend/routes/authRoutes.js - all routes
**What We Do:** Validate and sanitize inputs, use Supabase parameterized queries
**Impact If Missed:** Attacker can run SQL like: `email = ' OR '1'='1` to bypass auth

---

## 🔑 Token Edge Cases

### 5. Access Token Expiry (Most Common!)
**Location:** frontend/src/utils/api.js → response interceptor
**What We Do:** Catch 401 with code 'TOKEN_EXPIRED', silently refresh, retry original request
**Impact If Missed:** Every 15 minutes, all users get logged out mid-session

### 6. Concurrent Requests When Token Expires
**Location:** frontend/src/utils/api.js → isRefreshing flag + refreshQueue
**What We Do:** If 3 requests expire at same time, only do 1 refresh and queue the others
**Impact If Missed:** 3 simultaneous refresh requests → race condition → one wins, two fail → app breaks

### 7. Infinite Retry Loop
**Location:** frontend/src/utils/api.js → _retry flag check
**What We Do:** Mark request with _retry=true before retrying, skip refresh if already marked
**Impact If Missed:** Request → 401 → refresh → retry → 401 → refresh → ... → browser crashes

### 8. Page Refresh (Memory Loss)
**Location:** frontend/src/context/AuthContext.jsx → initAuth useEffect
**What We Do:** On app load, try /auth/refresh to restore access token from httpOnly cookie
**Impact If Missed:** Every page refresh = logged out → terrible UX

### 9. Refresh Token Theft Detection
**Location:** backend/routes/authRoutes.js → /refresh route
**What We Do:** Refresh Token Rotation - each use generates new token, invalidates old
**Impact If Missed:** If attacker steals refresh token, they stay logged in forever

### 10. Revoked Token Still in Cookie
**Location:** backend/routes/authRoutes.js → /refresh route
**What We Do:** Check is_revoked in database. If true, deny and clear cookie.
**Impact If Missed:** Logged-out users can get new access tokens

### 11. Deleted User Still Has Token
**Location:** backend/routes/authRoutes.js → /refresh route
**What We Do:** Check if user exists in DB when refreshing
**Impact If Missed:** Deleted accounts can still access the API

---

## 🍪 Cookie Edge Cases

### 12. Cookie Not Sent Cross-Origin
**Location:** backend/server.js (cors credentials:true), frontend/src/utils/api.js (withCredentials:true)
**What We Do:** Set credentials:true on BOTH sides
**Impact If Missed:** Refresh token cookie never sent → every 15 min login required

### 13. Cookie Stolen via XSS
**Location:** backend/routes/authRoutes.js → setRefreshTokenCookie function
**What We Do:** httpOnly:true prevents any JavaScript from reading the cookie
**Impact If Missed:** XSS attack steals refresh token → attacker stays logged in indefinitely

### 14. Cookie Sent to Wrong Path
**Location:** backend/routes/authRoutes.js → setRefreshTokenCookie (path: '/auth/refresh')
**What We Do:** Only send cookie when browser requests /auth/refresh
**Impact If Missed:** Cookie sent with EVERY request → wastes bandwidth, more exposure surface

### 15. Cookie Over HTTP (Not HTTPS) in Production
**Location:** backend/routes/authRoutes.js → secure: production check
**What We Do:** In production, cookie only sent over HTTPS
**Impact If Missed:** Cookie can be intercepted on public WiFi (man-in-the-middle)

### 16. CSRF Attacks on Cookie
**Location:** backend/routes/authRoutes.js → sameSite: 'strict'
**What We Do:** Cookie only sent when request originates from same site
**Impact If Missed:** Evil website can make your browser send authenticated requests to your API

---

## 🛡️ Security Edge Cases

### 17. Brute Force Attack
**Location:** backend/middleware/rateLimiter.js
**What We Do:** Max 5 login attempts per 15 minutes per IP+email combo
**Impact If Missed:** Attacker tries millions of passwords → accounts compromised

### 18. Password Stored Plain Text
**Location:** backend/routes/authRoutes.js → bcrypt.hash with saltRounds:12
**What We Do:** ALWAYS hash passwords before storing
**Impact If Missed:** Database breach = all user passwords exposed = catastrophic

### 19. Sensitive Data in JWT Payload
**Location:** backend/routes/authRoutes.js → generateAccessToken function
**What We Do:** Only put userId, email, role in JWT (not password, sensitive data)
**Why?** JWT payload is BASE64 ENCODED, not encrypted! Anyone can decode it!
**Impact If Missed:** Password or sensitive data exposed in every request

### 20. Missing auth Middleware on Protected Route
**Location:** backend/routes/protectedRoutes.js - every route uses authenticate
**What We Do:** Add authenticate middleware to every protected route
**Impact If Missed:** That route is publicly accessible to anyone

---

## 💻 Frontend Edge Cases

### 21. Flash of "Not Logged In" State
**Location:** frontend/src/components/ProtectedRoute.jsx → loading check
**What We Do:** Show spinner while loading=true (auth being verified)
**Impact If Missed:** Page loads → briefly shows "not logged in" → redirects to login → auth check completes → redirects back → terrible UX

### 22. "Remember Where User Was Going"
**Location:** frontend/src/components/ProtectedRoute.jsx → state: { from: location }
Frontend/src/pages/Login.jsx → from variable
**What We Do:** Store intended destination before redirecting to login
**Impact If Missed:** User always redirected to /dashboard after login, even if they wanted /settings

### 23. Auto-logout on Force Logout
**Location:** frontend/src/utils/api.js → window.dispatchEvent('auth:logout')
frontend/src/context/AuthContext.jsx → window.addEventListener('auth:logout')
**What We Do:** When refresh fails, dispatch custom event, AuthContext listens and clears state
**Impact If Missed:** API calls fail silently, user stuck in broken state

### 24. Stale User Data in JWT
**Location:** backend/routes/authRoutes.js → /auth/me route
**What We Do:** For current user info, fetch fresh from DB (role might have changed since JWT issued)
**Impact If Missed:** User role changes in DB, but JWT still shows old role → permission errors or wrong access

---

## 🗄️ Database Edge Cases

### 25. Refresh Token Stored as Plain Text
**Location:** backend/routes/authRoutes.js → hashToken function
**What We Do:** Hash refresh tokens with SHA256 before storing
**Impact If Missed:** DB breach = attacker steals refresh tokens = can impersonate all users

### 26. Expired Tokens Piling Up in DB
**Location:** backend/routes/authRoutes.js → after successful login, cleanup old tokens
**What We Do:** Delete expired/revoked tokens after each login
**Impact If Missed:** refresh_tokens table grows indefinitely → slow queries → DB bloat

### 27. Multiple Active Sessions (Multi-Device)
**Location:** backend/routes/authRoutes.js → separate token per login, /sessions route
**What We Do:** Each login creates separate refresh token; all tracked in DB
**Impact If Missed:** Logout on one device logs out ALL devices (bad UX) OR can't see active sessions

---

## 📝 Quick Reference: Error Codes

| Code | Meaning | Frontend Action |
|------|---------|----------------|
| `TOKEN_EXPIRED` | Access token expired | Auto-refresh silently |
| `INVALID_TOKEN` | Token malformed/tampered | Redirect to login |
| `NO_TOKEN` | No auth header sent | Attach token, or login |
| `TOKEN_REVOKED` | Refresh token revoked | Redirect to login |
| `REFRESH_TOKEN_EXPIRED` | 7 days passed | Redirect to login |
| `NO_REFRESH_TOKEN` | Cookie missing | Redirect to login |
| `USER_NOT_FOUND` | User deleted | Redirect to login |
| `INSUFFICIENT_ROLE` | Wrong role | Redirect to unauthorized |











=====================================
🗺️ Start Here — Understand the Concept First
1. README.md
Read the top section "Core Concepts"

What is JWT
Access Token vs Refresh Token
What is httpOnly Cookie
Why NOT localStorage


🔙 Backend — Read in This Order
2. backend/.env
Understand: What secrets/config the server needs
3. backend/config/supabase.js
Understand: How we connect to the database
Short file ~20 lines — easy!
4. backend/middleware/rateLimiter.js
Understand: How we block brute force attacks
Learn: What is middleware
5. backend/middleware/authMiddleware.js
Understand: How server verifies JWT on every request
This is the "security guard" of your API
6. backend/routes/authRoutes.js ⭐ MOST IMPORTANT
Understand: 
  - /register → how user is created
  - /login → how tokens are issued
  - /refresh → how silent token refresh works
  - /logout → how session is destroyed

Read in this order inside the file:
  1. Helper functions at top (generateAccessToken, hashToken etc)
  2. /register route
  3. /login route
  4. /refresh route
  5. /logout route
7. backend/routes/protectedRoutes.js
Understand: How protected routes use the authenticate middleware
Notice: Every route has "authenticate" in it
8. backend/server.js
Understand: How everything is connected together
  - CORS setup
  - Cookie parser
  - Routes registered

🖥️ Frontend — Read in This Order
9. frontend/src/utils/api.js ⭐ MOST IMPORTANT
Understand:
  - Why we store token in memory (not localStorage)
  - REQUEST interceptor → auto attach token
  - RESPONSE interceptor → auto refresh when expired
  - The isRefreshing flag → why it prevents bugs
10. frontend/src/context/AuthContext.jsx ⭐ VERY IMPORTANT
Understand:
  - How auth state is shared across whole app
  - initAuth → how page refresh is handled
  - login/logout/register functions
11. frontend/src/hooks/useAuth.js
Understand: Just a shortcut to use AuthContext
Tiny file — 5 minutes
12. frontend/src/components/ProtectedRoute.jsx
Understand:
  - How pages are blocked for non-logged-in users
  - The loading check (prevents redirect flash)
  - How "remember where user was going" works
13. frontend/src/App.jsx
Understand: How routes are set up
Notice: Dashboard is wrapped in ProtectedRoute
14. frontend/src/pages/Register.jsx
Understand: Form validation on frontend
15. frontend/src/pages/Login.jsx
Understand: 
  - How login calls AuthContext
  - How redirect after login works
16. frontend/src/pages/Dashboard.jsx
Understand:
  - How to make authenticated API calls
  - Notice: No manual token handling needed!
  - api.get() just works automatically

🚨 Read Last — Edge Cases
17. EDGE_CASES.md
After understanding everything above,
read this to understand what breaks
if you skip any step

🧠 Simple Summary
README          → Learn concepts
↓
supabase.js     → Database connection
↓
rateLimiter     → Block attackers
↓
authMiddleware  → Verify tokens
↓
authRoutes      → Core auth logic (BIGGEST FILE)
↓
server.js       → Connect everything
↓
api.js          → Frontend token magic (MOST IMPORTANT FRONTEND FILE)
↓
AuthContext     → Global auth state
↓
ProtectedRoute  → Block non-logged-in users
↓
Pages           → UI that uses all of the above
↓
EDGE_CASES.md   → What breaks if you miss something

⏱️ Time Estimate
FileTimeREADME.md20 minBackend files1-2 hoursFrontend files1-2 hoursEDGE_CASES.md30 minTotal3-4 hours