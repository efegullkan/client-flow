import { NextResponse } from "next/server";
import { ConfigError, requireServerEnv } from "@/lib/env";
import { getStripe } from "@/server/stripe/client";
import { handleStripeEvent, parseStripeEvent, SignatureError } from "@/server/stripe/webhook";
import { createEmailNotifier, createSupabaseWebhookStore } from "@/server/stripe/webhook-store";
import { logError } from "@/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // The signature is computed over the exact raw bytes, so read the body as text (never request.json()).
  const rawBody = await request.text();
  try {
    const secret = requireServerEnv("STRIPE_WEBHOOK_SECRET");
    const event = parseStripeEvent(getStripe(), rawBody, request.headers.get("stripe-signature"), secret);
    const result = await handleStripeEvent(event, createSupabaseWebhookStore(), createEmailNotifier());
    return new NextResponse(result.body, { status: result.status });
  } catch (e) {
    if (e instanceof SignatureError) return new NextResponse("Invalid signature", { status: 400 });
    if (e instanceof ConfigError) {
      logError("webhook.config", e);
      return new NextResponse("Webhook is not configured", { status: 500 });
    }
    logError("webhook", e);
    return new NextResponse("Webhook error", { status: 500 });
  }
}
