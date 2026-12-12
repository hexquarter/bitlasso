"use client"

import { useCallback, useEffect, useState } from "react"
import { BadgeCheck, Bot, FilePlus2, Loader2, ShieldCheck, UserRound } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { nip19 } from "nostr-tools"
import * as Receipts from "@bitlasso/receipts"
import type { Wallet } from "@bitlasso/sdk"

type Props = {
  wallet: Wallet
}

interface ReceiptRow {
  id: string
  title: string
  amountSats?: number
  createdAt: number
  valid: boolean
  countersigned?: boolean
  agent: boolean
  client?: string
  paymentTo?: string
  coordinate: string
}

export const WorkReceiptsPanel: React.FC<Props> = ({ wallet }) => {
  const [issuing, setIssuing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<ReceiptRow[]>([])
  const [summary, setSummary] = useState<{ receiptCount: number; countersignedCount: number; distinctClients: number; totalSats: number } | null>(null)

  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [clientNpub, setClientNpub] = useState("")
  const [isAgent, setIsAgent] = useState(false)

  const pubkey = wallet.nostrConnection.pubkey
  const npub = nip19.npubEncode(pubkey)
  const [paymentTo, setPaymentTo] = useState<string | undefined>(undefined)

  useEffect(() => {
    // Embed a payable lightning address so receipts are directly payable
    wallet.getLightningAddress().then(setPaymentTo).catch(() => setPaymentTo(undefined))
  }, [wallet])

  const loadReceipts = useCallback(async () => {
    setLoading(true)
    try {
      const fetched = await Receipts.fetchWorkReceipts({ pubkeys: [pubkey], timeoutMs: 6000 })
      setRows(fetched.map((f) => ({
        id: f.parsed?.id ?? '?',
        title: f.parsed?.title ?? '(unreadable)',
        amountSats: f.parsed?.amountSats,
        createdAt: f.parsed?.createdAt ?? f.event.created_at,
        valid: f.verification.valid,
        countersigned: f.confirmationValid,
        agent: f.parsed?.agent ?? false,
        client: f.parsed?.client,
        paymentTo: f.parsed?.paymentTo,
        coordinate: f.parsed?.coordinate ?? '',
      })))
      setSummary(Receipts.summarizeReputation(fetched))
    } catch (err) {
      console.error('Failed to load receipts:', err)
    } finally {
      setLoading(false)
    }
  }, [pubkey])

  useEffect(() => {
    void loadReceipts()
  }, [loadReceipts])

  const handleIssue = async () => {
    if (!title.trim()) {
      toast.error('A receipt needs a title')
      return
    }
    setIssuing(true)
    try {
      let client: string | undefined
      if (clientNpub.trim()) {
        const decoded = nip19.decode(clientNpub.trim())
        if (decoded.type !== 'npub') throw new Error('Client must be an npub')
        client = decoded.data as string
      }
      const draft = Receipts.draftWorkReceipt({
        title: title.trim(),
        description: description.trim() || undefined,
        amountSats: amount ? Number(amount) : undefined,
        paymentMethod: amount ? 'bolt11' : 'none',
        deliverable: undefined,
        issuerName: undefined,
        agent: isAgent,
        client,
        paymentTo,
        feeBps: Receipts.DEFAULT_FEE_BPS,        // BitLasso usage fee (1%), applied automatically
        feeTo: (import.meta.env.VITE_BITLASSO_FEE_ADDRESS as string | undefined) || Receipts.PROTOCOL_FEE_ADDRESS,
      })
      const signed = await wallet.nostrConnection.sign(draft)
      const publishedTo = await Receipts.publishEvent(signed as unknown as Parameters<typeof Receipts.publishEvent>[0])
      if (!publishedTo.length) {
        toast.error('No relay accepted the receipt — check your connection and try again')
      } else {
        toast.success('Work receipt published', { description: `To ${publishedTo.length} relay(s) · signed by ${npub.slice(0, 16)}…` })
        setTitle(''); setDescription(''); setAmount(''); setClientNpub('')
        await loadReceipts()
      }
    } catch (err) {
      console.error('Failed to issue receipt:', err)
      toast.error('Could not issue receipt', { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setIssuing(false)
    }
  }

  return (
    <Card id="receipts">
      <CardHeader className="flex flex-col">
        <CardTitle className="flex lg:flex-row flex-col justify-between w-full gap-5">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:w-full gap-2">
            <p className="border-primary/40 flex gap-2 font-serif font-light text-2xl">Work receipts</p>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
              {npub.slice(0, 12)}…{npub.slice(-6)}
            </p>
          </div>
        </CardTitle>
        <CardDescription>
          Issued automatically when a checkout settles, or by your agents over MCP. Manual issue below is optional.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {/* Reputation summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'receipts', value: summary?.receiptCount },
            { label: 'countersigned', value: summary?.countersignedCount },
            { label: 'clients', value: summary?.distinctClients },
            { label: 'total sats', value: summary?.totalSats },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-border/40 bg-card px-4 py-3">
              <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{s.label}</p>
              <p className="mt-1 text-xl font-semibold text-foreground">{loading ? '—' : (s.value ?? 0)}</p>
            </div>
          ))}
        </div>

        {/* Issue form */}
        <div className="rounded-xl border border-border/40 bg-muted/30 p-5 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receipt-title">Work title *</Label>
              <Input id="receipt-title" placeholder="Landing page build" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receipt-amount">Amount (sats)</Label>
              <Input id="receipt-amount" type="number" min="0" placeholder="25000" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receipt-desc">Description</Label>
            <Input id="receipt-desc" placeholder="Designed and shipped a responsive landing page" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="receipt-client">Client npub (enables countersignature)</Label>
            <Input id="receipt-client" placeholder="npub1…" value={clientNpub} onChange={(e) => setClientNpub(e.target.value)} />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Switch id="receipt-agent" checked={isAgent} onCheckedChange={setIsAgent} />
              <Label htmlFor="receipt-agent" className="flex items-center gap-2 cursor-pointer">
                <Bot className="h-4 w-4 text-primary" />
                Work performed by an AI agent
              </Label>
            </div>
            <Button onClick={handleIssue} disabled={issuing} className="gap-2" variant="outline">
              {issuing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FilePlus2 className="h-4 w-4" />}
              Manual issue (optional)
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            <span className="text-primary font-medium">Automated:</span> receipts are issued automatically when a payment request settles, and agents issue their own via <code className="font-mono text-[11px]">bitlasso-mcp</code> — <code className="font-mono text-[11px]">record_paid_work</code> closes the loop in one call.
          </p>
          <p className="text-xs text-muted-foreground">
            Payable receipts include the BitLasso usage fee ({(Receipts.DEFAULT_FEE_BPS / 100).toFixed(0)}%): the payer sends <span className="font-medium text-foreground">amount + fee</span> — you receive the amount, the fee keeps the protocol running.
          </p>
        </div>

        {/* History */}
        <div className="flex flex-col gap-2">
          {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          {!loading && rows.length === 0 && (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No receipts yet — issue your first one above. It takes one signature and lives on public relays forever.
            </p>
          )}
          {!loading && rows.map((r) => (
            <div key={r.coordinate} className="flex items-center gap-3 sm:gap-4 rounded-xl border border-border/40 bg-card px-3 sm:px-4 py-3">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${r.valid ? 'bg-primary/10' : 'bg-destructive/10'}`}>
                <BadgeCheck className={`h-4 w-4 ${r.valid ? 'text-primary' : 'text-destructive'}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{r.title}</p>
                <p className="font-mono text-[11px] text-muted-foreground truncate">
                  {new Date(r.createdAt * 1000).toLocaleDateString()} · {r.amountSats ? `${r.amountSats.toLocaleString()} sats` : 'no amount'} · {r.id.slice(0, 12)}…
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {r.agent && <Bot className="h-4 w-4 text-muted-foreground" />}
                {r.client && (r.countersigned
                  ? <span title="Countersigned by client"><ShieldCheck className="h-4 w-4 text-primary" /></span>
                  : <span title="Awaiting client countersignature"><UserRound className="h-4 w-4 text-muted-foreground" /></span>)}
                {r.paymentTo && (
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-full bg-primary/10 text-primary" title={`Payable at ${r.paymentTo}`}>
                  payable
                </span>
              )}
              <span className={`font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-full ${r.valid ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'}`}>
                  {r.valid ? 'valid' : 'invalid'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
