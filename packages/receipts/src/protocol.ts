/**
 * BitLasso Work Receipts — protocol constants and types.
 *
 * A work receipt is a signed, backendless Nostr event that attests that a unit
 * of work was delivered and (optionally) paid in bitcoin. Anyone can verify it
 * with nothing but the event itself and a relay. No server, no custody.
 */

/** Addressable event (NIP-33) carrying a work receipt issued by the worker. */
export const WORK_RECEIPT_KIND = 3078;

/** Addressable event (NIP-33) carrying a client countersignature for a receipt. */
export const WORK_CONFIRMATION_KIND = 3079;

/** Addressable event (NIP-33) offering a job to agents (or humans). */
export const JOB_OFFER_KIND = 3090;

/** Addressable event (NIP-33): an agent announcing itself (capabilities, endpoint, payment). */
export const AGENT_REGISTRATION_KIND = 3100;

/** Addressable event (NIP-33): periodic agent heartbeat — uptime is derived from these. */
export const AGENT_HEARTBEAT_KIND = 3101;

/** Addressable event (NIP-33): an agent claiming a job offer (first valid claim wins). */
export const JOB_CLAIM_KIND = 3102;

/** Addressable event (NIP-33): a client's signed budget commitment for a job — the agent's payment security. */
export const PAYMENT_INTENT_KIND = 3103;

export type PaymentMethod = 'bolt11' | 'payment_hash' | 'spark' | 'onchain' | 'none';

export interface WorkReceiptData {
  /** Short title of the delivered work */
  title: string;
  /** Optional longer description of the work */
  description?: string;
  /** Amount received (or due) in satoshis */
  amountSats?: number;
  /** ISO-8601 currency if amount is not sats (e.g. "USD"), omit for sats */
  currency?: string;
  /** How the work was paid / will be paid */
  paymentMethod?: PaymentMethod;
  /** Payment reference: bolt11 invoice, lightning payment hash, spark tx, or btc txid */
  paymentRef?: string;
  /** Proof of delivery: sha256 hex of the deliverable, or a URI */
  deliverable?: string;
  /** NIP-19 code (nevent/naddr) referencing the Nostr event documenting the work */
  workRef?: string;
  /** Name of the issuing agent (human, or agent software + version) */
  issuerName?: string;
  /** Whether the work was performed by an autonomous software agent */
  agent?: boolean;
  /** Free-form topic tags */
  tags?: string[];
  /** Client's Nostr pubkey (hex) the receipt is issued to; enables countersigning */
  client?: string;
  /** Job offer coordinate (`3090:<pubkey>:<d>`) this receipt fulfills */
  job?: string;
  /** Payee's lightning address (LUD-16) — makes the receipt directly payable */
  paymentTo?: string;
  /** Service fee in basis points (100 = 1%), added on top of amount when paying */
  feeBps?: number;
  /** Lightning address where the fee portion goes */
  feeTo?: string;
  /** Explicit d-tag value; a random one is generated if omitted */
  id?: string;
  /** Creation time (seconds); defaults to now */
  createdAt?: number;
}

export interface ParsedReceipt {
  id: string;
  pubkey: string;
  createdAt: number;
  title: string;
  description?: string;
  amountSats?: number;
  currency?: string;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  deliverable?: string;
  workRef?: string;
  issuerName?: string;
  agent: boolean;
  tags: string[];
  /** Pubkey hex of the client, if a countersigned client is bound */
  client?: string;
  /** Job offer coordinate this receipt fulfills */
  job?: string;
  /** Payee lightning address (LUD-16) — the receipt is directly payable */
  paymentTo?: string;
  /** Service fee in basis points (100 = 1%) */
  feeBps?: number;
  /** Lightning address where the fee portion goes */
  feeTo?: string;
  /** Addressable event coordinate a/npub form: `3078:<pubkey>:<d>` */
  coordinate: string;
}

/** A parsed job offer (kind 3090). */
export interface ParsedJobOffer {
  id: string;
  pubkey: string;
  createdAt: number;
  title: string;
  description?: string;
  /** Budget in satoshis */
  budgetSats?: number;
  paymentMethod: PaymentMethod;
  /** Where to send the payment: bolt11 invoice, lightning address, etc. */
  paymentRef?: string;
  /** Expected proof of delivery (sha256, URI, description) */
  deliverable?: string;
  /** Unix seconds; job offers expire after this */
  deadline?: number;
  tags: string[];
  /** Addressable event coordinate: `3090:<pubkey>:<d>` */
  coordinate: string;
}

export interface AgentRegistrationData {
  /** Agent display name */
  name: string;
  description?: string;
  /** What the agent can do (e.g. ["translation", "code-review"]) */
  capabilities?: string[];
  /** Lightning address where job payments go */
  paymentTo?: string;
  /** How clients reach the agent (MCP url, webhook, nostr DM…) */
  endpoint?: string;
  /** Minimum sats the agent accepts per job */
  satsMin?: number;
  /** Maximum sats the agent accepts per job */
  satsMax?: number;
  /** Explicit d-tag; random if omitted */
  id?: string;
}

export interface ParsedAgentRegistration {
  id: string;
  pubkey: string;
  createdAt: number;
  name: string;
  description?: string;
  capabilities: string[];
  paymentTo?: string;
  endpoint?: string;
  satsMin?: number;
  satsMax?: number;
  /** Addressable coordinate: `3100:<pubkey>:<d>` */
  coordinate: string;
}

export interface ParsedJobClaim {
  id: string;
  /** Pubkey of the claiming agent */
  pubkey: string;
  createdAt: number;
  /** Job offer coordinate (`3090:<pubkey>:<d>`) being claimed */
  job: string;
  note?: string;
}

export interface ParsedPaymentIntent {
  id: string;
  /** Pubkey of the payer (the client committing the budget) */
  pubkey: string;
  createdAt: number;
  /** Job offer coordinate this budget covers */
  job: string;
  /** Committed amount in sats (what the agent receives) */
  amountSats?: number;
  /** Where the payment will be sent */
  paymentTo?: string;
  /** Intent expires at this unix time (seconds) */
  expiresAt?: number;
}

export interface ReceiptVerification {
  valid: boolean;
  id?: string;
  pubkey?: string;
  errors: string[];
  /** Confidence notes — the receipt may be valid but weak (e.g. no payment proof) */
  warnings: string[];
}
