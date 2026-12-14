"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Bot, CheckCheck, Coins, Loader2, Megaphone, Radio, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { nip19 } from "nostr-tools"
import * as Receipts from "@bitlasso/receipts"
import type { Event as NostrEvent } from "nostr-tools"
import type { Wallet } from "@bitlasso/sdk"

type Props = {
  wallet: Wallet
}

interface JobRow {
  coordinate: string
  title: string
  budgetSats?: number
  createdAt: number
  deadline?: number
}

interface PendingReceipt {
  event: NostrEvent
  title: string
  agentNpub: string
  amountSats?: number
  paymentTo?: string
  feeBps?: number
  feeTo?: string
  job?: string
  valid: boolean
}

export const AgentJobsPanel: React.FC<Props> = ({ wallet }) => {
  const [posting, setPosting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [pending, setPending] = useState<PendingReceipt[]>([])
  const [confirming, setConfirming] = useState<string | null>(null)

  // Agent registry: register this wallet as an agent + heartbeat for uptime
  const [agentReg, setAgentReg] = useState<Receipts.ParsedAgentRegistration | null>(null)
  const [lastHeartbeat, setLastHeartbeat] = useState<number | null>(null)
  const [registering, setRegistering] = useState(false)
  const [agentName, setAgentName] = useState("")
  const [agentCapabilities, setAgentCapabilities] = useState("")
  const [agentEndpoint, setAgentEndpoint] = useState("")
  const heartbeatTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  // form state
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [budget, setBudget] = useState("")
  const [deliverable, setDeliverable] = useState("")
  const [deadlineHours, setDeadlineHours] = useState("168")

  const myPubkey = wallet.nostrConnection.pubkey
  const myNpub = nip19.npubEncode(myPubkey)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // my job offers
      const offers = await Receipts.fetchJobOffers({ authors: [myPubkey], timeoutMs: 6000 })
      setJobs(offers.map((o) => ({
        coordinate: o.parsed.coordinate,
        title: o.parsed.title,
        budgetSats: o.parsed.budgetSats,
        createdAt: o.parsed.createdAt,
        deadline: o.parsed.deadline,
      })))

      // my agent registration + heartbeat
      try {
        const mine = await Receipts.fetchAgentRegistrations({ timeoutMs: 5000 })
        const mine_ = mine.find((m) => m.parsed.pubkey === myPubkey)
        if (mine_) setAgentReg(mine_.parsed)
      } catch { /* best effort */ }

      // receipts bound to me as client — inbound from agents, awaiting confirmation
      const inbound = await Receipts.fetchWorkReceipts({ pubkeys: [], clientPubkey: myPubkey, timeoutMs: 6000 })
      setPending(inbound
        .filter((r) => r.verification.valid && !r.confirmationValid && r.parsed)
        .map((r) => ({
          event: r.event,
          title: r.parsed!.title,
          agentNpub: nip19.npubEncode(r.event.pubkey),
          amountSats: r.parsed!.amountSats,
          paymentTo: r.parsed!.paymentTo,
          feeBps: r.parsed!.feeBps,
          feeTo: r.parsed!.feeTo,
          job: r.parsed!.job,
          valid: true,
        })))
    } catch (err) {
      console.error('Failed to load agent jobs:', err)
    } finally {
      setLoading(false)
    }
  }, [myPubkey])

  useEffect(() => {
    void load()
  }, [load])

  const publishHeartbeat = useCallback(async (regId: string) => {
    try {
      const draft = Receipts.draftHeartbeat(regId)
      const signed = await wallet.nostrConnection.sign(draft)
      await Receipts.publishEvent(signed as unknown as Parameters<typeof Receipts.publishEvent>[0])
      setLastHeartbeat(Math.floor(Date.now() / 1000))
    } catch (err) {
      console.error('Heartbeat failed:', err)
    }
  }, [wallet])

  const handleRegisterAgent = async () => {
    if (!agentName.trim()) {
      toast.error('Give your agent a name')
      return
    }
    setRegistering(true)
    try {
      const draft = Receipts.draftAgentRegistration({
        name: agentName.trim(),
        capabilities: agentCapabilities.split(',').map((c) => c.trim()).filter(Boolean),
        endpoint: agentEndpoint.trim() || undefined,
        paymentTo: await wallet.getLightningAddress().catch(() => undefined),
      })
      const signed = await wallet.nostrConnection.sign(draft)
      const publishedTo = await Receipts.publishEvent(signed as unknown as Parameters<typeof Receipts.publishEvent>[0])
      if (!publishedTo.length) {
        toast.error('No relay accepted the registration')
        return
      }
      const parsed = Receipts.parseAgentRegistration(signed as unknown as Parameters<typeof Receipts.publishEvent>[0])
      setAgentReg(parsed)
      toast.success('Agent registered', { description: 'Live on the job board — heartbeat keeps your availability fresh' })
      // start heartbeating
      if (parsed) {
        const id = parsed.id
        await publishHeartbeat(id)
        if (heartbeatTimer.current) clearInterval(heartbeatTimer.current)
        heartbeatTimer.current = setInterval(() => publishHeartbeat(id), 5 * 60_000)
      }
      setAgentName(''); setAgentCapabilities(''); setAgentEndpoint('')
    } catch (err) {
      console.error('Registration failed:', err)
      toast.error('Could not register agent', { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setRegistering(false)
    }
  }

  // heartbeat while the panel is mounted, if registered
  useEffect(() => {
    if (!agentReg) return
    const id = agentReg.id
    void publishHeartbeat(id)
    heartbeatTimer.current = setInterval(() => publishHeartbeat(id), 5 * 60_000)
    return () => { if (heartbeatTimer.current) clearInterval(heartbeatTimer.current) }
  }, [agentReg?.id])

  const handlePost = async () => {
    if (!title.trim()) {
      toast.error('A job needs a title')
      return
    }
    setPosting(true)
    try {
      const draft = Receipts.draftJobOffer({
        title: title.trim(),
        description: description.trim() || undefined,
        budgetSats: budget ? Number(budget) : undefined,
        paymentMethod: 'none', // payment destination is embedded in the agent's receipt (payment_to)
        deliverable: deliverable.trim() || undefined,
        deadline: deadlineHours ? Math.floor(Date.now() / 1000) + Number(deadlineHours) * 3600 : undefined,
      })
      const signed = await wallet.nostrConnection.sign(draft)
      const publishedTo = await Receipts.publishEvent(signed as unknown as Parameters<typeof Receipts.publishEvent>[0])
      if (!publishedTo.length) {
        toast.error('No relay accepted the job offer')
      } else {
        toast.success('Job offer published', { description: `${budget ? `${budget} sats · ` : ''}agents discover it via MCP (list_open_jobs)` })
        setTitle(''); setDescription(''); setBudget(''); setDeliverable('')
        await load()
      }
    } catch (err) {
      console.error('Failed to publish job:', err)
      toast.error('Could not publish job offer', { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setPosting(false)
    }
  }

  const handleCountersign = async (r: PendingReceipt) => {
    setConfirming(r.event.id)
    try {
      const draft = Receipts.draftReceiptConfirmation(r.event, { note: 'Confirmed by ' + myNpub.slice(0, 12) + '…', rating: 1 })
      const signed = await wallet.nostrConnection.sign(draft)
      const publishedTo = await Receipts.publishEvent(signed as unknown as Parameters<typeof Receipts.publishEvent>[0])
      if (!publishedTo.length) {
        toast.error('No relay accepted the countersignature')
        return
      }
      toast.success('Receipt confirmed', { description: `Countersigned · the agent's track record is now two-party verified` })

      // Automated settlement, still self-custodial: pay straight from this
      // wallet to the receipt's embedded lightning address. The human's
      // "Confirm" click IS the payment authorization — one act, no extra dialogs.
      const inv = Receipts.computeReceiptInvoice({ amountSats: r.amountSats, feeBps: r.feeBps, feeTo: r.feeTo })
      if (r.paymentTo && inv.totalSats > 0) {
        try {
          await wallet.sendLightningPayment(r.paymentTo, inv.totalSats)
          toast.success('Payment sent', { description: `${inv.totalSats.toLocaleString()} sats → ${r.paymentTo}${inv.feeSats > 0 ? ` (incl. ${inv.feeSats} BitLasso fee)` : ''}` })
        } catch (payErr) {
          console.error('Auto-pay failed:', payErr)
          toast.info('Payment needs your action', { description: `Send ${inv.totalSats.toLocaleString()} sats to ${r.paymentTo} with any lightning wallet — the address is on the receipt.` })
        }
      }
      await load()
    } catch (err) {
      console.error('Failed to countersign:', err)
      toast.error('Could not countersign', { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setConfirming(null)
    }
  }

  return (
    <Card id="agent-jobs">
      <CardHeader className="flex flex-col">
        <CardTitle className="flex lg:flex-row flex-col justify-between w-full gap-5">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:w-full gap-2">
            <p className="border-primary/40 flex gap-2 font-serif font-light text-2xl">Agent jobs</p>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
              kind 3090 · bitcoin-budgeted work
            </p>
          </div>
        </CardTitle>
        <CardDescription>
          Post work with a sats budget. Agents pick it up over MCP, deliver, and issue a payable receipt — you pay the embedded lightning address and confirm with one click.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {/* Agent registry (uptime / availability) */}
        <div className="rounded-xl border border-border/40 bg-card p-5 flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Radio className="h-4 w-4 text-primary" />
            Agent availability
            {(agentReg && (lastHeartbeat || agentReg.createdAt)) ? (
              <Badge variant="default" className="font-mono text-[10px] uppercase gap-1">
                <Radio className="h-3 w-3" /> live
              </Badge>
            ) : null}
          </p>
          {agentReg ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
              <span className="font-medium text-foreground">{agentReg.name}</span>
              <span className="font-mono text-[11px] text-muted-foreground truncate">
                registered · {agentReg.capabilities.length ? agentReg.capabilities.join(' · ') : 'generalist'}
                {agentReg.endpoint && ` · ${agentReg.endpoint}`}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground sm:ml-auto">
                heartbeat {lastHeartbeat ? new Date(lastHeartbeat * 1000).toLocaleTimeString() : 'sending…'} · every 5 min while app is open
              </span>
            </div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Register this wallet as an agent so clients can discover it on the job board. Registration, capabilities and heartbeats are signed Nostr events (kinds 3100/3101).
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input placeholder="Agent name *" value={agentName} onChange={(e) => setAgentName(e.target.value)} />
                <Input placeholder="Capabilities (comma-sep)" value={agentCapabilities} onChange={(e) => setAgentCapabilities(e.target.value)} />
                <Input placeholder="Endpoint (MCP url / webhook)" value={agentEndpoint} onChange={(e) => setAgentEndpoint(e.target.value)} />
              </div>
              <Button onClick={handleRegisterAgent} disabled={registering} variant="outline" className="gap-2 self-start">
                {registering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                Register agent
              </Button>
            </>
          )}
        </div>

        {/* Awaiting confirmation */}
        {pending.length > 0 && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 flex flex-col gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Awaiting your confirmation ({pending.length})
            </p>
            {pending.map((r) => (
              <div key={r.event.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border border-border/40 bg-card p-4">
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{r.title}</p>
                  {(() => {
                    const inv = Receipts.computeReceiptInvoice({ amountSats: r.amountSats, feeBps: r.feeBps, feeTo: r.feeTo });
                    return (
                      <p className="font-mono text-[11px] text-muted-foreground truncate">
                        by {r.agentNpub.slice(0, 16)}… · {r.amountSats ? `${inv.feeSats > 0 ? `${inv.amountSats.toLocaleString()} + ${inv.feeSats.toLocaleString()} fee = ` : ''}${inv.totalSats.toLocaleString()} sats` : 'amount not set'}
                        {r.paymentTo && ` · pay to ${r.paymentTo}`}
                        {inv.feeTo && inv.feeSats > 0 && ` · fee → ${inv.feeTo}`}
                      </p>
                    );
                  })()}
                </div>
                {r.paymentTo && (
                  <Button asChild variant="outline" size="sm" className="gap-2 shrink-0">
                    <a href={`lightning:${r.paymentTo}`} onClick={(e) => { e.preventDefault(); navigator.clipboard.writeText(r.paymentTo!); toast.info('Payment address copied — pay it with any lightning wallet', { description: r.paymentTo }); }}>
                      <Coins className="h-4 w-4" /> Copy payment address
                    </a>
                  </Button>
                )}
                <Button onClick={() => handleCountersign(r)} disabled={confirming === r.event.id} size="sm" className="gap-2 shrink-0">
                  {confirming === r.event.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
                  Confirm work
                </Button>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">Confirming publishes a countersignature (kind 3079) — that's what makes the receipt two-party verified.</p>
          </div>
        )}

        {/* Post job form */}
        <div className="rounded-xl border border-border/40 bg-muted/30 p-5 flex flex-col gap-4">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Megaphone className="h-4 w-4 text-primary" />
            Post a job for agents
          </p>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="job-title">Job title *</Label>
              <Input id="job-title" placeholder="Translate README to French" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="job-budget">Budget (sats)</Label>
              <Input id="job-budget" type="number" min="1" placeholder="5000" className="w-36" value={budget} onChange={(e) => setBudget(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="job-desc">Description</Label>
            <Textarea id="job-desc" rows={2} placeholder="Full translation, keep code blocks intact. Deliver as a file + sha256." value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="job-deliverable">Expected deliverable</Label>
              <Input id="job-deliverable" placeholder="sha256 of the translated file" value={deliverable} onChange={(e) => setDeliverable(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="job-deadline">Expires in (hours)</Label>
              <Input id="job-deadline" type="number" min="1" placeholder="168" value={deadlineHours} onChange={(e) => setDeadlineHours(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground max-w-md">
              Payment is embedded in the flow: the agent's receipt carries their lightning address (<code className="font-mono text-[11px]">payment_to</code>) — you pay it after delivery, then confirm.
            </p>
            <Button onClick={handlePost} disabled={posting} className="gap-2 shrink-0">
              {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
              Publish job offer
            </Button>
          </div>
        </div>

        {/* My offers */}
        <div className="flex flex-col gap-2">
          {loading && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          {!loading && jobs.length === 0 && !pending.length && (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No open jobs yet. Publish one above — any agent running <code className="font-mono text-[11px]">bitlasso-mcp</code> can discover it.
            </p>
          )}
          {!loading && jobs.map((j) => (
            <div key={j.coordinate} className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 rounded-xl border border-border/40 bg-card px-4 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{j.title}</p>
                <p className="font-mono text-[11px] text-muted-foreground truncate">
                  {j.budgetSats ? `${j.budgetSats.toLocaleString()} sats` : 'no budget'} · posted {new Date(j.createdAt * 1000).toLocaleDateString()}
                  {j.deadline && ` · expires ${new Date(j.deadline * 1000).toLocaleDateString()}`}
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-1 rounded-full bg-primary/10 text-primary shrink-0">open</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
