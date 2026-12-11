# @bitlasso/mcp

**MCP server for BitLasso verifiable work receipts.** Let AI agents issue and
verify proof-of-work credentials on Nostr — backendless, non-custodial.

## Run

```sh
npm install -g @bitlasso/mcp
BITLASSO_NSEC=nsec1... bitlasso-mcp
```

- `BITLASSO_NSEC` — the issuing Nostr secret key (bech32 `nsec1...` or hex). If
  unset, the server runs in **verification-only mode**.
- `BITLASSO_RELAYS` — optional comma-separated relay list (defaults to public relays).

## Client config (e.g. Claude Desktop / OpenCode)

```json
{
  "mcpServers": {
    "bitlasso": {
      "command": "bitlasso-mcp",
      "env": { "BITLASSO_NSEC": "nsec1..." }
    }
  }
}
```

## Tools

| Tool | Description |
|---|---|
| `issue_work_receipt` | Sign and publish a receipt attesting delivered work (title, sats, payment ref, deliverable hash, agent flag, optional client npub) |
| `fetch_work_receipts` | Fetch an identity's receipts from relays, verify them, and summarize reputation |
| `verify_work_receipt` | Verify any raw receipt (and optional countersignature) event — pure crypto, offline |
| `identity` | Show the npub the server signs with |

Receipts are Nostr kind-3078 addressable events; client confirmations are
kind-3079. Protocol details in [`@bitlasso/receipts`](../receipts/README.md).

MIT licensed.
