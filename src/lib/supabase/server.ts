import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireSupabasePublic } from "@/lib/env";

/** User-scoped client (anon key + the user's session). RLS applies to every query. */
export async function createClient() {
  const cookieStore = await cookies(); // reading cookies first opts the route into dynamic rendering
  const { url, anonKey } = requireSupabasePublic();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}
