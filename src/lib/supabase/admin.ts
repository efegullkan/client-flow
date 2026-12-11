import "server-only";
import { createClient } from "@supabase/supabase-js";
import { requireServerEnv, requireSupabasePublic } from "@/lib/env";

/**
 * Service-role client. BYPASSES RLS. Only import this from the few server modules that
 * legitimately need it: public invoice lookup by token, Stripe webhook processing, seed script.
 * Never expose its results without whitelisting fields.
 */
export function createAdminClient() {
  const { url } = requireSupabasePublic();
  return createClient(url, requireServerEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
