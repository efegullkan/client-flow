"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { LOGO_MAX_BYTES, LOGO_TYPES, profileSchema } from "@/lib/validation/profile";
import { emptyToNull } from "@/lib/validation/common";
import { fail, ok, zodFail, type ActionResult } from "@/server/action-result";
import { friendlyDbError } from "@/server/db-errors";
import { logError } from "@/server/logger";

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: v.full_name,
      company_name: emptyToNull(v.company_name),
      company_address: emptyToNull(v.company_address),
      phone: emptyToNull(v.phone),
      default_currency: v.default_currency,
      invoice_prefix: v.invoice_prefix.toUpperCase(),
      default_tax_rate: v.default_tax_rate,
      payment_instructions: emptyToNull(v.payment_instructions),
    })
    .eq("id", user.id);
  if (error) return fail(friendlyDbError("profile.update", error, "Could not save your settings."));
  revalidatePath("/", "layout");
  return ok();
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Magic-number check so a renamed file with a spoofed MIME type is rejected. */
function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

export async function uploadLogoAction(formData: FormData): Promise<ActionResult<{ url: string }>> {
  const { supabase, user } = await requireUser();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return fail("Choose an image to upload.");
  if (file.size > LOGO_MAX_BYTES) return fail("The logo must be 2 MB or smaller.");
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return fail("Use a PNG, JPEG or WebP image.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImage(bytes);
  if (!sniffed || sniffed !== file.type) return fail("That file does not look like a valid image.");

  const path = `${user.id}/logo-${Date.now()}.${EXT[sniffed]}`;
  const { error: uploadError } = await supabase.storage.from("logos").upload(path, bytes, { contentType: sniffed, upsert: false });
  if (uploadError) {
    logError("profile.logo.upload", uploadError);
    return fail("Could not upload the logo. Make sure the storage migration has been applied.");
  }
  const { data: pub } = supabase.storage.from("logos").getPublicUrl(path);

  const { data: prev } = await supabase.from("profiles").select("company_logo").eq("id", user.id).maybeSingle();
  const { error } = await supabase.from("profiles").update({ company_logo: pub.publicUrl }).eq("id", user.id);
  if (error) return fail(friendlyDbError("profile.logo.save", error, "Could not save the logo."));

  // Best-effort cleanup of the previous logo object.
  const old = (prev as { company_logo: string | null } | null)?.company_logo;
  const marker = "/logos/";
  if (old && old.includes(marker)) {
    const oldPath = decodeURIComponent(old.split(marker)[1] ?? "");
    if (oldPath.startsWith(`${user.id}/`)) await supabase.storage.from("logos").remove([oldPath]);
  }
  revalidatePath("/", "layout");
  return ok({ url: pub.publicUrl });
}

export async function removeLogoAction(): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const { data: prev } = await supabase.from("profiles").select("company_logo").eq("id", user.id).maybeSingle();
  const { error } = await supabase.from("profiles").update({ company_logo: null }).eq("id", user.id);
  if (error) return fail(friendlyDbError("profile.logo.remove", error));
  const old = (prev as { company_logo: string | null } | null)?.company_logo;
  if (old?.includes("/logos/")) {
    const oldPath = decodeURIComponent(old.split("/logos/")[1] ?? "");
    if (oldPath.startsWith(`${user.id}/`)) await supabase.storage.from("logos").remove([oldPath]);
  }
  revalidatePath("/", "layout");
  return ok();
}
