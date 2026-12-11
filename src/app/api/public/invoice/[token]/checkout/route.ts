import { NextResponse } from "next/server";
import { ConfigError } from "@/lib/env";
import { CheckoutError, createCheckoutSessionForToken } from "@/server/stripe/checkout";
import { logError } from "@/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const { url } = await createCheckoutSessionForToken(token);
    return NextResponse.json({ url });
  } catch (e) {
    if (e instanceof CheckoutError) {
      const status = e.code === "not_found" ? 404 : e.code === "stripe" ? 502 : 409;
      return NextResponse.json({ error: e.message }, { status });
    }
    if (e instanceof ConfigError) {
      logError("checkout.config", e);
      return NextResponse.json({ error: "Online payments are not configured for this installation yet." }, { status: 503 });
    }
    logError("checkout", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
