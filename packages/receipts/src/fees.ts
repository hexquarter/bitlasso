/** Default BitLasso usage fee applied to payable receipts (basis points): 1%. */
export const DEFAULT_FEE_BPS = 100;

/**
 * Protocol fee destination (lightning address). Baked in at build time via
 * VITE_BITLASSO_FEE_ADDRESS (or BITLASSO_FEE_ADDRESS in Node); must point at
 * a live LNURL-pay endpoint.
 */
const envFeeAddress =
  (typeof process !== 'undefined' && (process as any).env?.BITLASSO_FEE_ADDRESS) ||
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_BITLASSO_FEE_ADDRESS);
export const PROTOCOL_FEE_ADDRESS = envFeeAddress || 'fees@bitlasso.xyz';

/**
 * The BitLasso usage fee is part of the protocol: every payable receipt
 * carries fee_bps + fee_to automatically. Callers may override the values,
 * but a receipt with an amount always ships with fee terms.
 */
export function resolveFeeTerms(override?: { feeBps?: number; feeTo?: string }): { feeBps: number; feeTo: string } {
  return {
    feeBps: override?.feeBps ?? DEFAULT_FEE_BPS,
    feeTo: override?.feeTo ?? PROTOCOL_FEE_ADDRESS,
  };
}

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
 * The BitLasso usage fee is a protocol constant: when the receipt carries no
 * explicit fee terms, the default (DEFAULT_FEE_BPS → PROTOCOL_FEE_ADDRESS)
 * applies.
 */
export function computeReceiptInvoice(input: {
  amountSats?: number;
  paymentTo?: string;
  feeBps?: number;
  feeTo?: string;
}): ReceiptInvoice {
  const amountSats = Math.max(0, Math.floor(input.amountSats ?? 0));
  const terms = resolveFeeTerms({ feeBps: input.feeBps, feeTo: input.feeTo });
  const feeSats = Math.floor((amountSats * terms.feeBps) / 10_000);
  return {
    amountSats,
    feeSats,
    totalSats: amountSats + feeSats,
    feeTo: feeSats > 0 ? terms.feeTo : undefined,
    paymentTo: input.paymentTo,
  };
}

/** Format sats compactly for UI display. */
export function formatSats(n: number): string {
  return n.toLocaleString('en-US');
}
