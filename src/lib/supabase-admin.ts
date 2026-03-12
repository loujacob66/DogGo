import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Server-only Supabase client with service role key.
// This bypasses RLS and has full admin access.
// NEVER import this from a "use client" file.
// Lazy-initialized so it doesn't fail at build time when the env var isn't set.

let _supabaseAdmin: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!_supabaseAdmin) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    _supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return _supabaseAdmin;
}
