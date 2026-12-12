/** Default BitLasso usage fee applied to payable receipts (basis points): 1%. */
export const DEFAULT_FEE_BPS = 100;

/**
 * Protocol fee destination (lightning address). Deployments can override it
 * at the call site (e.g. from env) — it must point at a live LNURL-pay endpoint.
 */
export const PROTOCOL_FEE_ADDRESS = 'fees@bitlasso.xyz';

/**
 * Fee / invoice math for payable receipts.
 *
 * A receipt with `payment_to` and `fee_bps` is payable as:
 *   total = amount + fee,  fee = round(amount * feeBps / 10000)
 * The payee receives `amount`, the fee destination receives `fee`.
 */

export interface ReceiptInvoice {
  /** Amount the payee receives (sats) */
  amountSats: number;
  /** Fee in sats (0 when no fee configured) */
  feeSats: number;
  /** Total the payer sends (sats) */
  totalSats: number;
  /** Where the fee goes (undefined when no fee configured) */
  feeTo?: string;
  /** Where the payee amount goes */
  paymentTo?: string;
}

/**
 * Compute the invoice for a receipt's payment terms.
 * Pass the parsed receipt fields; missing/zero values yield no fee.
 */
export function computeReceiptInvoice(input: {
  amountSats?: number;
  paymentTo?: string;
  feeBps?: number;
  feeTo?: string;
}): ReceiptInvoice {
  const amountSats = Math.max(0, Math.floor(input.amountSats ?? 0));
  const bps = Math.max(0, Math.floor(input.feeBps ?? 0));
  const feeSats = bps > 0 && input.feeTo ? Math.floor((amountSats * bps) / 10_000) : 0;
  return {
    amountSats,
    feeSats,
    totalSats: amountSats + feeSats,
    feeTo: feeSats > 0 ? input.feeTo : undefined,
    paymentTo: input.paymentTo,
  };
}

/** Format sats compactly for UI display. */
export function formatSats(n: number): string {
  return n.toLocaleString('en-US');
}
