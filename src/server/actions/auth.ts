"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation/auth";
import { fail, ok, zodFail, type ActionResult } from "@/server/action-result";
import { logError } from "@/server/logger";

export async function loginAction(input: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      if (error.code === "email_not_confirmed") return fail("Please confirm your email address before signing in.");
      return fail("Invalid email or password.");
    }
    return ok();
  } catch (e) {
    logError("auth.login", e);
    return fail("Authentication is currently unavailable. Check the Supabase configuration.");
  }
}

export async function registerAction(input: unknown): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: { full_name: parsed.data.full_name },
        emailRedirectTo: `${publicEnv.appUrl}/auth/callback?next=/dashboard`,
      },
    });
    if (error) {
      if (error.code === "weak_password") return fail("That password is too weak. Try a longer one.");
      if (error.code === "over_email_send_rate_limit") return fail("Too many attempts. Please wait a moment and retry.");
      logError("auth.register", error);
      return fail("Could not create the account. Please try again.");
    }
    return ok({ needsConfirmation: !data.session });
  } catch (e) {
    logError("auth.register", e);
    return fail("Authentication is currently unavailable. Check the Supabase configuration.");
  }
}

export async function forgotPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${publicEnv.appUrl}/auth/callback?next=/reset-password`,
    });
    if (error) logError("auth.forgot", error);
    // Same response whether or not the account exists (prevents user enumeration).
    return ok();
  } catch (e) {
    logError("auth.forgot", e);
    return fail("Could not send the reset email. Check the Supabase configuration.");
  }
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return fail("Your reset link has expired. Request a new one.");
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      logError("auth.reset", error);
      return fail(error.code === "same_password" ? "Choose a password you have not used before." : "Could not update the password.");
    }
    return ok();
  } catch (e) {
    logError("auth.reset", e);
    return fail("Could not update the password.");
  }
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
