/**
 * Transactional messages for the order pipeline (PRD §4.6 "Messages", §5.2).
 *
 * SMTP is optional: `packages/email` degrades to a logged `skipped` result
 * when `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` are not configured, mirroring the
 * PRD's key-optional pattern. Nothing here throws on missing config — the
 * caller treats a skipped send as a no-op.
 */

import { type EmailResult, sendEmail } from "@trendy/email";
import { logger } from "@trendy/logging";

export interface OrderConfirmationInput {
  to: string;
  storeName: string;
  orderId: string;
}

/**
 * After-sell / order-confirmation message sent once an order is submitted
 * (webhook → PocketBase `orders` → POD create-order). Fire-and-forget: the
 * webhook response does not depend on the mail send.
 */
export async function sendOrderConfirmation(input: OrderConfirmationInput): Promise<EmailResult> {
  const result = await sendEmail({
    to: input.to,
    subject: `Your ${input.storeName} order ${input.orderId.slice(0, 8)} is confirmed`,
    text: `Thanks for your order!\n\nOrder: ${input.orderId}\nStore: ${input.storeName}\n\nWe'll email you again once it ships.`,
  });
  if (result.skipped) {
    logger.info(
      { to: input.to, orderId: input.orderId },
      "storefront: order confirmation skipped (SMTP not configured)",
    );
  }
  return result;
}
