import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/domain";

/** Validates the session with the Supabase Auth server (not just the cookie). */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
});

/** For pages / actions: returns the user-scoped client + user, or redirects to login. */
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login?expired=1");
  const supabase = await createClient();
  return { supabase, user };
}

export const getProfile = cache(async (): Promise<Profile> => {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) throw new Error("Could not load profile");
  if (data) return data as Profile;
  // Safety net if the signup trigger did not run (e.g. user created before migrations).
  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({ id: user.id, email: user.email })
    .select("*")
    .single();
  if (insertError || !created) throw new Error("Could not create profile");
  return created as Profile;
});
