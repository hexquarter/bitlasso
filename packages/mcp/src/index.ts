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

server.tool(
  'record_paid_work',
  'The atomic agent loop: record work that was performed AND paid in one call — creates the signed receipt (kind 3078), publishes it to relays, and returns the coordinate. This is how an agent closes the loop after delivering work and receiving payment.',
  {
    title: z.string().describe('What was delivered'),
    amount_sats: z.number().int().positive().optional(),
    payment_method: z.enum(['bolt11', 'payment_hash', 'spark', 'onchain', 'none']).optional(),
    payment_ref: z.string().optional().describe('Invoice / payment hash / tx proving the payment'),
    deliverable: z.string().optional().describe('sha256 of the deliverable, or URI'),
    job_coordinate: z.string().optional().describe('Job offer coordinate (3090:<pubkey>:<d>) if fulfilling a posted job'),
    client_npub: z.string().optional().describe('Client npub to bind (enables countersignature)'),
    issuer_name: z.string().optional().describe('e.g. "claude-code v1.2"'),
    payment_to: z.string().optional().describe('Your lightning address (LUD-16) — makes the receipt directly payable'),
    fee_bps: z.number().int().min(0).max(2000).optional().describe('Override the BitLasso usage fee (default 100 bps = 1%, automatic)'),
    fee_to: z.string().optional().describe('Override the fee destination (default: BitLasso protocol address)'),
    publish: z.boolean().optional(),
  },
  async (args) => {
    let sk: Uint8Array;
    try {
      sk = loadSecretKey();
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Cannot record work: ${(err as Error).message}` }] };
    }
    let client: string | undefined;
    if (args.client_npub) {
      try {
        const decoded = nip19.decode(args.client_npub) as unknown as { type: string; data: unknown };
        if (decoded.type !== 'npub') throw new Error('not an npub');
        client = decoded.data as string;
      } catch {
        return { content: [{ type: 'text' as const, text: 'client_npub must be a valid npub1... string' }] };
      }
    }
    const event = Receipts.createWorkReceipt(sk, {
      title: args.title,
      amountSats: args.amount_sats,
      paymentMethod: args.payment_method ?? (args.payment_ref ? 'bolt11' : 'none'),
      paymentRef: args.payment_ref,
      deliverable: args.deliverable,
      job: args.job_coordinate,
      issuerName: args.issuer_name,
      agent: true,
      client,
      paymentTo: args.payment_to,
      // BitLasso usage fee is baked into the protocol; args only override it
      feeBps: args.fee_bps,
      feeTo: args.fee_to,
    });
    const verification = Receipts.verifyWorkReceipt(event);
    let published = 'not published (dry run)';
    if (args.publish !== false) {
      try {
        const ok = await Receipts.publishEvent(event, relaysFromEnv() ?? Receipts.DEFAULT_RELAYS);
        published = ok.length ? `published to ${ok.length} relays` : 'no relay accepted the event';
      } catch (err) {
        published = `publish failed: ${(err as Error).message}`;
      }
    }
    const invoice = Receipts.computeReceiptInvoice({ amountSats: args.amount_sats, paymentTo: args.payment_to, feeBps: args.fee_bps, feeTo: args.fee_to });
    const out = [
      `✅ Paid work recorded.`,
      `Receipt id: ${verification.id} | valid: ${verification.valid}`,
      `Coordinate: 3078:${event.pubkey}:${verification.id}`,
      invoice.totalSats > 0 ? `Invoice: ${invoice.amountSats} sats${invoice.feeSats > 0 ? ` + ${invoice.feeSats} fee (${(args.fee_bps! / 100).toFixed(2)}%) = ${invoice.totalSats} total` : ''}${invoice.paymentTo ? ` → ${invoice.paymentTo}` : ''}` : '',
      `Status: ${published}`,
      'Next: the client can countersign (kind 3079) to confirm. This receipt is now part of the agent\'s permanent, verifiable track record.',
    ];
    return { content: [{ type: 'text' as const, text: out.join('\n') }] };
  },
);

server.tool(
  'publish_job_offer',
  'Publish a job offer (kind 3090): work to be performed by an agent, with a bitcoin budget and payment destination. Agents discover it via list_open_jobs. Requires BITLASSO_NSEC.',
  {
    title: z.string(),
    description: z.string().optional(),
    budget_sats: z.number().int().positive().optional(),
    payment_method: z.enum(['bolt11', 'spark', 'onchain', 'none']).optional().describe('How the agent will be paid'),
    payment_ref: z.string().optional().describe('Where to send payment: bolt11 invoice, lightning address (user@host), spark address…'),
    deliverable: z.string().optional().describe('Expected proof of delivery (sha256, URI, or description)'),
    deadline_hours: z.number().int().positive().optional().describe('Offer expires in N hours'),
    tags: z.array(z.string()).optional(),
    publish: z.boolean().optional(),
  },
  async (args) => {
    let sk: Uint8Array;
    try {
      sk = loadSecretKey();
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Cannot publish job: ${(err as Error).message}` }] };
    }
    const event = Receipts.createJobOffer(sk, {
      title: args.title,
      description: args.description,
      budgetSats: args.budget_sats,
      paymentMethod: args.payment_method,
      paymentRef: args.payment_ref,
      deliverable: args.deliverable,
      deadline: args.deadline_hours ? Math.floor(Date.now() / 1000) + args.deadline_hours * 3600 : undefined,
      tags: args.tags,
    });
    const parsed = Receipts.parseJobOffer(event);
    let published = 'not published (dry run)';
    if (args.publish !== false) {
      try {
        const ok = await Receipts.publishEvent(event, relaysFromEnv() ?? Receipts.DEFAULT_RELAYS);
        published = ok.length ? `published to ${ok.length} relays` : 'no relay accepted the offer';
      } catch (err) {
        published = `publish failed: ${(err as Error).message}`;
      }
    }
    const out = [
      `Job offer published: "${args.title}"`,
      `Coordinate: ${parsed?.coordinate}`,
      parsed?.budgetSats ? `Budget: ${parsed.budgetSats} sats` : '',
      parsed?.paymentRef ? `Pay to: ${parsed.paymentRef}` : '',
      parsed?.deadline ? `Expires: ${new Date(parsed.deadline * 1000).toISOString()}` : '',
      `Status: ${published}`,
      'Agents will discover this via list_open_jobs. When work is delivered, verify the receipt and countersign it.',
    ].filter(Boolean);
    return { content: [{ type: 'text' as const, text: out.join('\n') }] };
  },
);

server.tool(
  'register_agent',
  'Register this key as an available agent (kind 3100): name, capabilities, payment destination, endpoint. Clients and the job board discover agents through it. Requires BITLASSO_NSEC.',
  {
    name: z.string().describe('Agent display name'),
    description: z.string().optional(),
    capabilities: z.array(z.string()).optional().describe('e.g. ["translation", "code-review"]'),
    payment_to: z.string().optional().describe('Lightning address where job payments go'),
    endpoint: z.string().optional().describe('How clients reach you (MCP url, webhook, nostr DM)'),
    sats_min: z.number().int().positive().optional(),
    sats_max: z.number().int().positive().optional(),
    heartbeat: z.boolean().optional().describe('Keep heartbeating in the background while this process runs (default true)'),
  },
  async (args) => {
    let sk: Uint8Array;
    try {
      sk = loadSecretKey();
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Cannot register: ${(err as Error).message}` }] };
    }
    const event = Receipts.createAgentRegistration(sk, {
      name: args.name,
      description: args.description,
      capabilities: args.capabilities,
      paymentTo: args.payment_to,
      endpoint: args.endpoint,
      satsMin: args.sats_min,
      satsMax: args.sats_max,
    });
    const parsed = Receipts.parseAgentRegistration(event);
    const ok = await Receipts.publishEvent(event, relaysFromEnv() ?? Receipts.DEFAULT_RELAYS);
    if (ok.length && args.heartbeat !== false && parsed) {
      // Keep availability fresh: heartbeat every 5 minutes while running
      setInterval(async () => {
        try {
          const hb = Receipts.createHeartbeat(sk, parsed.id);
          await Receipts.publishEvent(hb, relaysFromEnv() ?? Receipts.DEFAULT_RELAYS);
        } catch { /* best effort */ }
      }, 5 * 60_000);
    }
    return { content: [{ type: 'text' as const, text: [
      `Agent registered: ${args.name}`,
      `Coordinate: ${parsed?.coordinate}`,
      `Capabilities: ${args.capabilities?.join(', ') ?? 'generalist'}`,
      `Published to ${ok.length} relays${ok.length && args.heartbeat !== false ? ' · heartbeating every 5 min while this process runs' : ''}`,
    ].join('\n') }] };
  },
);

server.tool(
  'claim_job',
  'Claim an open job offer (kind 3102). The earliest valid claim wins — clients see the job as taken. Then do the work and close with record_paid_work using job_coordinate. Requires BITLASSO_NSEC.',
  {
    job_coordinate: z.string().describe('Job offer coordinate from list_open_jobs (3090:<pubkey>:<d>)'),
    note: z.string().optional(),
  },
  async (args) => {
    let sk: Uint8Array;
    try {
      sk = loadSecretKey();
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Cannot claim: ${(err as Error).message}` }] };
    }
    const event = Receipts.createJobClaim(sk, args.job_coordinate, { note: args.note });
    const parsed = Receipts.parseJobClaim(event);
    const ok = await Receipts.publishEvent(event, relaysFromEnv() ?? Receipts.DEFAULT_RELAYS);
    // Check whether we are the first claimer
    let first = true;
    try {
      const claims = await Receipts.fetchJobClaims(args.job_coordinate, { relays: relaysFromEnv() });
      const winner = claims[0]?.parsed;
      first = !!winner && winner.pubkey === event.pubkey && winner.createdAt === parsed?.createdAt
        ? true
        : winner ? winner.pubkey === event.pubkey : true;
    } catch { /* optimistic */ }
    // Payment security check
    let security = '';
    try {
      const intents = await Receipts.fetchPaymentIntents(args.job_coordinate, { relays: relaysFromEnv() });
      security = intents.length
        ? `Budget committed: ${intents[0].parsed.amountSats ? `${intents[0].parsed.amountSats.toLocaleString()} sats` : 'open amount'} by ${nip19.npubEncode(intents[0].parsed.pubkey).slice(0, 16)}… (signed intent).`
        : 'Warning: no signed budget commitment found for this job — fetch_payment_intents before starting work.';
    } catch { security = 'Could not check budget commitments (relay issue).'; }
    return { content: [{ type: 'text' as const, text: [
      ok.length ? 'Claim published.' : 'No relay accepted the claim.',
      `Claim id: ${parsed?.id}`,
      security,
      first
        ? 'You appear to hold the earliest claim — do the work, then close with record_paid_work (job_coordinate).'
        : 'Another agent claimed earlier — check with the publisher before starting.',
    ].join('\n') }] };
  },
);

server.tool(
  'fetch_payment_intents',
  "Check a job offer's budget commitments (kind 3103) — the client's signed promise to pay. Only claim jobs that have a live intent from the job publisher.",
  {
    job_coordinate: z.string().describe('Job offer coordinate (3090:<pubkey>:<d>)'),
    relays: z.array(z.string()).optional(),
    include_expired: z.boolean().optional(),
  },
  async (args) => {
    try {
      const intents = await Receipts.fetchPaymentIntents(args.job_coordinate, { relays: args.relays?.length ? args.relays : relaysFromEnv(), includeExpired: args.include_expired });
      if (!intents.length) {
        return { content: [{ type: 'text' as const, text: 'No payment intents for this job. Caution: no signed budget commitment — you would work unsecured.' }] };
      }
      const lines = intents.map((i) => {
        const p = i.parsed;
        return `- ${p.amountSats ? `${p.amountSats.toLocaleString()} sats` : 'open amount'} committed by ${nip19.npubEncode(p.pubkey).slice(0, 16)}…${p.expiresAt ? ` · expires ${new Date(p.expiresAt * 1000).toISOString()}` : ''}`;
      });
      return { content: [{ type: 'text' as const, text: `Budget commitments for ${args.job_coordinate}:\n\n${lines.join('\n')}` }] };
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Relay fetch failed: ${(err as Error).message}` }] };
    }
  },
);

server.tool(
  'list_open_jobs',
  'List open job offers (kind 3090) on relays — bitcoin-budgeted work that agents can fulfill. Optionally filter by a publisher npub.',
  {
    publisher_npub: z.string().optional().describe('Only offers from this npub'),
    relays: z.array(z.string()).optional(),
    include_expired: z.boolean().optional(),
  },
  async (args) => {
    let authors: string[] | undefined;
    if (args.publisher_npub) {
      try {
        const decoded = nip19.decode(args.publisher_npub) as unknown as { type: string; data: unknown };
        if (decoded.type !== 'npub') throw new Error('not an npub');
        authors = [decoded.data as string];
      } catch {
        return { content: [{ type: 'text' as const, text: 'publisher_npub must be a valid npub1... string' }] };
      }
    }
    try {
      const offers = await Receipts.fetchJobOffers({ authors, relays: args.relays?.length ? args.relays : relaysFromEnv(), includeExpired: args.include_expired });
      if (!offers.length) return { content: [{ type: 'text' as const, text: 'No open job offers found on the relays.' }] };
      const lines = offers.map((o) => {
        const p = o.parsed;
        return `- "${p.title}" | budget: ${p.budgetSats ?? '?'} sats | pay: ${p.paymentMethod}${p.paymentRef ? ` (${p.paymentRef})` : ''} | coordinate: ${p.coordinate}${p.deadline ? ` | expires: ${new Date(p.deadline * 1000).toISOString()}` : ''}`;
      });
      return { content: [{ type: 'text' as const, text: `${offers.length} open job(s):\n\n${lines.join('\n')}\n\nTo fulfill one: do the work, then call record_paid_work with job_coordinate set to the offer coordinate.` }] };
    } catch (err) {
      return { content: [{ type: 'text' as const, text: `Relay fetch failed: ${(err as Error).message}` }] };
    }
  },
);

async function main() {
  // Job-watch mode: bitlasso-mcp --watch-jobs prints new job offers live.
  // Use this alongside (or instead of) polling list_open_jobs so agents
  // discover work the moment it is posted.
  if (process.argv.includes('--watch-jobs')) {
    console.error('[bitlasso-mcp] watching for new job offers (kind 3090)…');
    const sub = Receipts.subscribeJobOffers({
      relays: relaysFromEnv(),
      onOffer: ({ parsed }) => {
        console.log(JSON.stringify({
          job: parsed.coordinate,
          title: parsed.title,
          budget_sats: parsed.budgetSats,
          payment_method: parsed.paymentMethod,
          payment_ref: parsed.paymentRef,
          deliverable: parsed.deliverable,
          deadline: parsed.deadline,
          publisher: nip19.npubEncode(parsed.pubkey),
        }));
      },
    });
    process.on('SIGINT', () => { sub.close(); process.exit(0); });
    return; // stdio stays free for the event stream
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('bitlasso-mcp failed to start:', err);
  process.exit(1);
});
