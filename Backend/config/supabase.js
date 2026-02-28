// ============================================================
// config/supabase.js
// 
// This file sets up our database connection to Supabase.
// We use the SERVICE KEY here (not anon key) because our
// backend needs admin access to read/write user data.
//
// IMPACT IF USING ANON KEY: Row Level Security (RLS) would
// block most of our database operations
// ============================================================

const { createClient } = require('@supabase/supabase-js');

// These come from your .env file
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

// Validate that we have the required config
// IMPACT: If these are missing, ALL database operations will fail
if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ MISSING SUPABASE CONFIG!');
  console.error('   Check your .env file has SUPABASE_URL and SUPABASE_SERVICE_KEY');
  process.exit(1); // Stop the server - no point running without DB
}

// Create the Supabase client
// This is what we use to query our database throughout the app
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    // We manage our own auth, don't use Supabase Auth
    // (We're using Supabase just as a database)
    persistSession: false,
    autoRefreshToken: false,
  }
});

module.exports = supabase;