import "server-only";
import Stripe from "stripe";
import { requireServerEnv } from "@/lib/env";

let cached: Stripe | null = null;

export function getStripe(): Stripe {
  if (!cached) {
    cached = new Stripe(requireServerEnv("STRIPE_SECRET_KEY"), { maxNetworkRetries: 2, appInfo: { name: "ClientFlow" } });
  }
  return cached;
}
