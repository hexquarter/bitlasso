#!/usr/bin/env node
/**
 * BitLasso MCP server — verifiable work receipts for AI agents.
 *
 * Backendless: receipts are signed Nostr events published to public relays.
 * Configure the issuing key with the BITLASSO_NSEC environment variable
 * (bech32 nsec or hex). Without it, only read/verify tools are available.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { nip19 } from 'nostr-tools';
import * as Receipts from '@bitlasso/receipts';

const NSEC_ENV = process.env.BITLASSO_NSEC;
const RELAYS_ENV = process.env.BITLASSO_RELAYS;

function relaysFromEnv(): string[] | undefined {
  if (!RELAYS_ENV) return undefined;
  return RELAYS_ENV.split(',').map((r) => r.trim()).filter(Boolean);
}

function loadSecretKey(): Uint8Array {
  if (!NSEC_ENV) {
    throw new Error(
      'No signing key configured. Set the BITLASSO_NSEC environment variable (nsec1... or hex) to enable receipt issuance.',
    );
  }
  if (NSEC_ENV.startsWith('nsec')) {
    const decoded = nip19.decode(NSEC_ENV);
    return decoded.data as Uint8Array;
  }
  if (/^[0-9a-fA-F]{64}$/.test(NSEC_ENV)) {
    return Uint8Array.from(Buffer.from(NSEC_ENV, 'hex'));
  }
  throw new Error('BITLASSO_NSEC must be an nsec1... bech32 string or a 64-char hex secret key.');
}

const server = new McpServer(
  { name: 'bitlasso-receipts', version: '0.1.0' },
  { instructions: 'Issue, publish, fetch and verify BitLasso work receipts: signed Nostr events proving delivered work and Bitcoin payment. Backendless — data lives on public Nostr relays.' },
);

server.tool(
  'identity',
  'Show the Nostr identity this MCP server would use to sign receipts (npub + relay config)',
  {},
  async () => {
    if (!NSEC_ENV) {
      return { content: [{ type: 'text' as const, text: 'No signing key configured (BITLASSO_NSEC unset). Verification-only mode.' }] };
    }
    const sk = loadSecretKey();
    const npub = nip19.npubEncode(Receipts.getPublicKey(sk));
    return { content: [{ type: 'text' as const, text: `Signing as: ${npub}\nRelays: ${relaysFromEnv()?.join(', ') ?? Receipts.DEFAULT_RELAYS.join(', ')}` }] };
  },
);

const issueSchema = {
    title: z.string().describe('Short title of the delivered work'),
    description: z.string().optional(),
    amount_sats: z.number().int().positive().optional().describe('Amount in satoshis'),
    payment_method: z.enum(['bolt11', 'payment_hash', 'spark', 'onchain', 'none']).optional(),
    payment_ref: z.string().optional().describe('Invoice, payment hash, tx id or spark tx'),
    deliverable: z.string().optional().describe('sha256 hex of the deliverable, or a URI'),
    work_ref: z.string().optional().describe('NIP-19 nevent/naddr of the Nostr event documenting the work'),
    issuer_name: z.string().optional().describe('e.g. "Claude Code v1.2"'),
    agent: z.boolean().optional().describe('Was the work performed by an autonomous agent?'),
    tags: z.array(z.string()).optional(),
    client_npub: z.string().optional().describe('Client npub to bind the receipt to (enables countersigning)'),
    publish: z.boolean().optional().describe('Publish to relays (default true)'),
} as const;

type IssueArgs = {
  title: string;
  description?: string;
  amount_sats?: number;
  payment_method?: 'bolt11' | 'payment_hash' | 'spark' | 'onchain' | 'none';
  payment_ref?: string;
  deliverable?: string;
  work_ref?: string;
  issuer_name?: string;
  agent?: boolean;
  tags?: string[];
  client_npub?: string;
  publish?: boolean;
};

server.tool(
  'issue_work_receipt',
  'Create and publish a signed work receipt (proof that work was delivered, optionally paid in bitcoin). Requires BITLASSO_NSEC.',
  issueSchema,
  async (args: IssueArgs) => {
    let sk: Uint8Array;
    try {
      sk = loadSecretKey();
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Cannot issue receipt: ${(err as Error).message}` }] };
    }
    let client: string | undefined;
    if (args.client_npub) {
      try {
        const decoded = nip19.decode(args.client_npub);
        if (decoded.type !== 'npub') throw new Error('not an npub');
        client = decoded.data as string;
      } catch {
        return { content: [{ type: 'text' as const, text: 'client_npub must be a valid npub1... string' }] };
      }
    }
    const event = Receipts.createWorkReceipt(sk, {
      title: args.title,
      description: args.description,
      amountSats: args.amount_sats,
      paymentMethod: args.payment_method,
      paymentRef: args.payment_ref,
      deliverable: args.deliverable,
      workRef: args.work_ref,
      issuerName: args.issuer_name,
      agent: args.agent,
      tags: args.tags,
      client,
    });
    const verification = Receipts.verifyWorkReceipt(event);
    let published = 'not published (dry run)';
    if (args.publish !== false) {
      try {
        const relays = relaysFromEnv() ?? Receipts.DEFAULT_RELAYS;
        const ok = await Receipts.publishEvent(event, relays);
        published = ok.length ? `published to ${ok.length}/${relays.length} relays: ${ok.join(', ')}` : 'no relay accepted the event';
      } catch (err) {
        published = `publish failed: ${(err as Error).message}`;
      }
    }
    const npub = nip19.npubEncode(event.pubkey);
    const out = [
      `Receipt id: ${verification.id}`,
      `Issuer npub: ${npub}`,
      `Coordinate: 3078:${event.pubkey}:${verification.id}`,
      `Valid: ${verification.valid}${verification.warnings.length ? ` (warnings: ${verification.warnings.join('; ')})` : ''}`,
      `Status: ${published}`,
      '',
      JSON.stringify(event, null, 2),
    ];
    return { content: [{ type: 'text' as const, text: out.join('\n') }] };
  },
);

server.tool(
  'fetch_work_receipts',
  'Fetch the work receipts issued by a npub (or hex pubkey) from Nostr relays, with verification results and a reputation summary',
  {
    npub: z.string().describe('npub1... or hex pubkey of the worker/agent'),
    relays: z.array(z.string()).optional(),
    since_days: z.number().int().positive().optional().describe('Only fetch receipts newer than N days'),
  },
  async (args) => {
    let pubkey: string;
    const raw = args.npub;
    if (/^[0-9a-f]{64}$/.test(raw)) {
      pubkey = raw;
    } else {
      try {
        const decoded = nip19.decode(raw) as unknown as { type: string; data: unknown };
        if (decoded.type !== 'npub') throw new Error('not an npub');
        pubkey = decoded.data as string;
      } catch {
        return { content: [{ type: 'text' as const, text: 'npub must be a valid npub1... or hex pubkey' }] };
      }
    }
    const since = args.since_days ? Math.floor(Date.now() / 1000) - args.since_days * 86_400 : undefined;
    try {
      const receipts = await Receipts.fetchWorkReceipts({
        pubkeys: [pubkey],
        relays: args.relays?.length ? args.relays : relaysFromEnv(),
        since,
      });
      if (!receipts.length) {
        return { content: [{ type: 'text' as const, text: `No work receipts found for ${args.npub}.` }] };
      }
      const summary = Receipts.summarizeReputation(receipts);
      const lines = [
        `Reputation summary for ${args.npub}:`,
        `  receipts: ${summary.receiptCount} valid (${summary.invalidCount} invalid)`,
        `  countersigned: ${summary.countersignedCount}`,
        `  distinct clients: ${summary.distinctClients}`,
        `  total: ${summary.totalSats} sats`,
        '',
        ...receipts.map((r) => {
          const p = r.parsed;
          const status = r.verification.valid ? (r.confirmationValid ? 'countersigned' : 'valid') : 'INVALID';
          return `- [${status}] "${p?.title}" (${p?.amountSats ?? '?'} sats, ${p?.paymentMethod}) id=${p?.id} at=${p?.createdAt}${p?.deliverable ? ` deliverable=${p.deliverable.slice(0, 16)}…` : ''}`;
        }),
      ];
      return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Relay fetch failed: ${(err as Error).message}` }] };
    }
  },
);

server.tool(
  'verify_work_receipt',
  'Cryptographically verify a work receipt event (pass the raw JSON event). Checks signature, event hash and structure.',
  {
    event: z.string().describe('Raw JSON of the kind-3078 receipt event'),
    confirmation_event: z.string().optional().describe('Raw JSON of the kind-3079 countersignature event, if verifying a pair'),
  },
  async (args) => {
    let event;
    try {
      event = JSON.parse(args.event);
    } catch {
      return { content: [{ type: 'text' as const, text: 'event is not valid JSON' }] };
    }
    const v = Receipts.verifyWorkReceipt(event);
    const parsed = Receipts.parseWorkReceipt(event);
    let confirmation: string | undefined;
    if (args.confirmation_event) {
      try {
        const conf = JSON.parse(args.confirmation_event);
        const res = Receipts.verifyReceiptConfirmation(event, conf);
        confirmation = res.valid
          ? 'countersignature: VALID (client confirmed receipt)'
          : `countersignature INVALID: ${res.errors.join('; ')}`;
      } catch {
        confirmation = 'confirmation_event is not valid JSON';
      }
    }
    const out = [
      `valid: ${v.valid}`,
      v.errors.length ? `errors: ${v.errors.join('; ')}` : '',
      v.warnings.length ? `warnings: ${v.warnings.join('; ')}` : '',
      `issuer: ${parsed?.pubkey}`,
      `title: ${parsed?.title} | amount: ${parsed?.amountSats ?? '?'} sats | payment: ${parsed?.paymentMethod}`,
      confirmation ?? '',
      JSON.stringify(v, null, 2),
    ].filter(Boolean);
    return { content: [{ type: 'text' as const, text: out.join('\n') }] };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('bitlasso-mcp failed to start:', err);
  process.exit(1);
});
