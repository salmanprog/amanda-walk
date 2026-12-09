import Stripe from "stripe";
import { getStripeSecretKey } from "@/lib/env";

export function getStripe() {
  return new Stripe(getStripeSecretKey(), {
    apiVersion: "2026-08-26.dahlia",
  });
}
