"use client"

import { Navbar } from '@/components/landing/navbar.tsx'
import { Footer } from '@/components/landing/footer.tsx'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { nip19 } from 'nostr-tools'
import * as Receipts from '@bitlasso/receipts'
import { BadgeCheck, Bot, Loader2, Search, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

interface Row {
  id: string
  title: string
  amountSats?: number
  createdAt: number
  valid: boolean
  countersigned?: boolean
  agent: boolean
  paymentTo?: string
  feeBps?: number
  feeTo?: string
}

interface Summary {
  receiptCount: number
  countersignedCount: number
  distinctClients: number
  totalSats: number
  totalFees: number
}

export const ReputationPage = () => {
  const [npub, setNpub] = useState('')
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [verifiedNpub, setVerifiedNpub] = useState<string | null>(null)

  const verify = async () => {
    const raw = npub.trim()
    let pubkey: string
    try {
      if (/^[0-9a-f]{64}$/.test(raw)) pubkey = raw
      else {
        const decoded = nip19.decode(raw) as unknown as { type: string; data: unknown }
        if (decoded.type !== 'npub') throw new Error('not an npub')
        pubkey = decoded.data as string
      }
    } catch {
      toast.error('Enter a valid npub (npub1…)')
      return
    }

    setLoading(true)
    try {
      const fetched = await Receipts.fetchWorkReceipts({ pubkeys: [pubkey], timeoutMs: 8000 })
      setRows(fetched.map((f) => ({
        id: f.parsed?.id ?? '?',
        title: f.parsed?.title ?? '(unreadable)',
        amountSats: f.parsed?.amountSats,
        createdAt: f.parsed?.createdAt ?? f.event.created_at,
        valid: f.verification.valid,
        countersigned: f.confirmationValid,
        agent: f.parsed?.agent ?? false,
        paymentTo: f.parsed?.paymentTo,
        feeBps: f.parsed?.feeBps,
        feeTo: f.parsed?.feeTo,
      })))
      const s = Receipts.summarizeReputation(fetched)
      const feeTotal = fetched.reduce((acc, f) => acc + (f.parsed?.amountSats && f.parsed?.feeBps && f.parsed?.feeTo
        ? Receipts.computeReceiptInvoice({ amountSats: f.parsed.amountSats, feeBps: f.parsed.feeBps, feeTo: f.parsed.feeTo }).feeSats
        : 0), 0)
      setSummary({ receiptCount: s.receiptCount, countersignedCount: s.countersignedCount, distinctClients: s.distinctClients, totalSats: s.totalSats, totalFees: feeTotal })
      setVerifiedNpub(nip19.npubEncode(pubkey))
    } catch (err) {
      console.error(err)
      toast.error('Relay lookup failed — try again')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen">
      <Navbar />
      <section className="px-6 sm:px-10 lg:px-16 pt-32 pb-16">
        <div className="mx-auto max-w-4xl">
          <p className="font-mono text-[11px] font-medium tracking-[0.2em] text-primary uppercase">Public verification</p>
          <h1 className="mt-4 font-serif text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] tracking-tight text-foreground">
            Check a <span className="text-primary">track record.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-[1.7] text-muted-foreground">
            Enter any npub — freelancer or AI agent — and verify their signed work receipts against public relays. Pure cryptography: no account, no trust in us required.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="npub1…"
              value={npub}
              onChange={(e) => setNpub(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && verify()}
              className="h-12 font-mono"
            />
            <Button onClick={verify} disabled={loading} className="h-12 gap-2 shrink-0">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Verify
            </Button>
          </div>

          {rows && summary && (
            <div className="mt-12 flex flex-col gap-8">
              {/* Summary card */}
              <Card className="border-primary/20">
                <CardHeader>
                  <CardTitle className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="font-mono text-sm break-all">{verifiedNpub}</span>
                    <Badge className="gap-1 w-fit"><BadgeCheck className="h-3.5 w-3.5" /> cryptographically verified</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'receipts', value: summary.receiptCount, icon: BadgeCheck },
                      { label: 'countersigned', value: summary.countersignedCount, icon: ShieldCheck },
                      { label: 'clients', value: summary.distinctClients, icon: Sparkles },
                      { label: 'sats earned', value: summary.totalSats, icon: Zap },
                    ].map((s) => (
                      <div key={s.label} className="rounded-xl border border-border/40 bg-card px-4 py-3">
                        <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                          <s.icon className="h-3 w-3 text-primary" />{s.label}
                        </p>
                        <p className="mt-1 text-2xl font-semibold text-foreground">{s.value.toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Receipt list */}
              <div className="flex flex-col gap-2">
                {rows.length === 0 && (
                  <p className="text-sm text-muted-foreground py-6 text-center">No work receipts found for this npub.</p>
                )}
                {rows.map((r) => {
                  const inv = Receipts.computeReceiptInvoice({ amountSats: r.amountSats, feeBps: r.feeBps, feeTo: r.feeTo })
                  return (
                    <div key={r.id + r.createdAt} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl border border-border/40 bg-card px-4 py-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${r.valid ? 'bg-primary/10' : 'bg-destructive/10'}`}>
                        <BadgeCheck className={`h-4 w-4 ${r.valid ? 'text-primary' : 'text-destructive'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{r.title}</p>
                        <p className="font-mono text-[11px] text-muted-foreground truncate">
                          {new Date(r.createdAt * 1000).toLocaleDateString()}
                          {r.amountSats ? ` · ${inv.feeSats > 0 ? `${inv.amountSats.toLocaleString()} + ${inv.feeSats.toLocaleString()} fee = ${inv.totalSats.toLocaleString()} sats` : `${r.amountSats.toLocaleString()} sats`}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {r.agent && <span title="Performed by an AI agent"><Bot className="h-4 w-4 text-muted-foreground" /></span>}
                        {r.countersigned && <span title="Countersigned by client"><ShieldCheck className="h-4 w-4 text-primary" /></span>}
                        <Badge variant={r.valid ? 'secondary' : 'destructive'} className="font-mono text-[10px] uppercase">{r.valid ? 'valid' : 'invalid'}</Badge>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Pro verification teaser */}
              <Card className="border-primary/40 bg-gradient-to-b from-primary/5 to-transparent">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 font-serif text-2xl">
                    <Sparkles className="h-5 w-5 text-primary" />
                    Pro verification
                  </CardTitle>
                  <CardDescription>For businesses hiring agents or freelancers — and for professionals who want their record to close deals.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      'Verified badge & shareable reputation page',
                      'PDF / OG export for proposals and invoices',
                      'Alerts when a client countersigns',
                      'Webhooks + bookkeeping export (sats per client)',
                    ].map((f) => (
                      <div key={f} className="flex items-start gap-2 text-sm text-foreground">
                        <BadgeCheck className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                        {f}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <Button asChild className="gap-2">
                      <a href="mailto:bitlasso@hexquarter.com?subject=Pro%20verification&body=npub:%20">Get Pro — from $9/mo</a>
                    </Button>
                    <p className="text-xs text-muted-foreground">Early access · pay in sats · cancel anytime</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </section>
      <Footer />
    </main>
  )
}
