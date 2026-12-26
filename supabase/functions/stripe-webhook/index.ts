import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

/**
 * Marks an order Paid when, and only when, Stripe says it was paid.
 *
 * The thank-you page used to do this from its own address, which anyone can
 * type. Stripe instead calls this function after a checkout completes, signed
 * with the webhook secret, so the request cannot be forged.
 *
 * Setup (Supabase and Stripe dashboards):
 *   1. Deploy:  npx supabase functions deploy stripe-webhook --no-verify-jwt
 *   2. Stripe → Developers → Webhooks → Add endpoint:
 *        https://<project>.supabase.co/functions/v1/stripe-webhook
 *      event: checkout.session.completed
 *   3. npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
 *      (STRIPE_SECRET_KEY is already used by create-checkout-session.)
 */

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", { apiVersion: "2023-10-16" });
const cryptoProvider = Stripe.createSubtleCryptoProvider();

serve(async (req) => {
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const signature = req.headers.get("stripe-signature");
  if (!secret || !signature) return new Response("Not configured", { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, secret, undefined, cryptoProvider);
  } catch (err) {
    return new Response(`Bad signature: ${(err as Error).message}`, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.client_reference_id;
    if (orderId && session.payment_status === "paid") {
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { error } = await admin.from("orders").update({ status: "Paid" }).eq("id", orderId).eq("status", "Pending");
      // A failure answers 500 so Stripe retries the delivery later.
      if (error) return new Response(error.message, { status: 500 });
    }
  }

  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
