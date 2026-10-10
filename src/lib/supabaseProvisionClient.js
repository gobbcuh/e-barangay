import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// A second, throwaway Supabase client used ONLY to create a brand-new
// auth user for FR-06 (admin creates a staff account), never for anything
// else. It must be a separate client, not the shared `supabase` export in
// supabaseClient.js: calling `auth.signUp()` on the admin's own client
// would briefly switch the admin's own session over to the new user. That
// fires `onAuthStateChange` on the shared client, which barangay-store.jsx
// listens to and immediately replaces the signed-in `user` with the new
// (role: 'resident') profile — which would make `admin` null for a tick
// and send the admin straight back to "/" (see __root.jsx's PortalGate).
//
// With `persistSession`/`autoRefreshToken` off, this client never writes
// to localStorage and never emits auth events anyone is listening to, so
// creating a new user through it leaves the admin's own session alone.
// Call `.auth.signOut()` on the returned client after use as a courtesy
// (nothing persists regardless), and let it get garbage-collected.
export function createProvisionClient() {
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
