# Payments — later stage (documentation only)

**Nothing in this file is implemented.** Today every order is **Pay at counter**:
`orders.payment_status = 'unpaid'`, `orders.payment_method = 'counter'`, the
`payments` table is empty, `business_settings.online_payments_enabled = false`,
and `PaymentProvider` has only the `counter` implementation.

## Planned approach (when the café is ready)

1. **UPI only, through an RBI-authorised payment aggregator.** No direct bank
   integration, no card/wallet support, no storing of payment credentials.
2. **Order created server-side first.** The client sends item ids + quantities;
   the `create-order` Edge Function recalculates the amount from current menu
   prices and inserts the order with `payment_status = 'unpaid'`.
3. **Payment intent/order created with the aggregator server-side** using the
   server-calculated amount only. Never trust a browser-supplied amount.
4. **Confirmation ONLY by a signed webhook.** The webhook endpoint must verify
   the provider's signature (HMAC) with a secret from environment variables,
   check the amount and order id, and be **idempotent** (a repeated webhook must
   not double-mark or double-refund). Only after verification: mark the order
   `paid`, write a `payments` row with the provider reference, and set the
   payment method to `online`.
5. **Expire abandoned payments.** A scheduled job (free Supabase Cron or GitHub
   Actions) cancels unpaid online orders after N minutes and marks the payment
   attempt expired.
6. **Refunds are handled in the gateway/aggregator dashboard.** No refund API is
   built in phase 1; future webhook events would record refund status.

## Cost rule still applies

Do not add a payment provider until the owner explicitly approves any fee.
Ask before adding any paid service. UPI at counter (cash/UPI collected by the
café staff) stays free and is already supported for bookkeeping.
