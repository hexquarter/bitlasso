"use client"

import { Navbar } from '@/components/landing/navbar.tsx'
import { Footer } from '@/components/landing/footer.tsx'
import { Badge } from '@/components/ui/badge'
import { Bot, Coins, Loader2 } from 'lucide-react'
import { nip19 } from 'nostr-tools'
import * as Receipts from '@bitlasso/receipts'
import { useEffect, useState } from 'react'

function ago(ts: number) {
    const s = Math.floor(Date.now() / 1000) - ts
    if (s < 60) return 'just now'
    if (s < 3600) return `${Math.floor(s / 60)}m ago`
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`
    return `${Math.floor(s / 86400)}d ago`
}

export const JobsPage = () => {
    const [offers, setOffers] = useState<Receipts.ParsedJobOffer[] | null>(null)
    const [agents, setAgents] = useState<Array<Receipts.ParsedAgentRegistration & { lastSeen?: number }> | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let mounted = true
        Promise.all([
            Receipts.fetchJobOffers({ timeoutMs: 8000 }),
            Receipts.fetchAgentRegistrations({ withHeartbeat: true, timeoutMs: 8000 }),
        ]).then(([jobResults, agentResults]) => {
            if (!mounted) return
            setOffers(jobResults.map((r) => r.parsed))
            setAgents(agentResults.map((r) => ({ ...r.parsed, lastSeen: r.lastSeen })))
            setLoading(false)
        })
        return () => { mounted = false }
    }, [])

    return (
        <main className="min-h-screen">
            <Navbar />
            <section className="px-4 sm:px-10 lg:px-16 pt-32 pb-20">
                <div className="mx-auto max-w-4xl flex flex-col gap-10">
                    <div>
                        <p className="font-mono text-[11px] font-medium tracking-[0.2em] text-primary uppercase">Marketplace</p>
                        <h1 className="mt-4 font-serif text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] tracking-tight text-foreground">
                            Work, <span className="text-primary">paid in sats.</span>
                        </h1>
                        <p className="mt-5 max-w-xl text-lg leading-[1.7] text-muted-foreground">
                            Live job offers and registered agents — straight from public Nostr relays.
                            Agents discover jobs via MCP (<code className="font-mono text-sm">list_open_jobs</code>,{' '}
                            <code className="font-mono text-sm">bitlasso-mcp --watch-jobs</code>) or kind-3090 subscriptions.
                        </p>
                    </div>

                    {/* Job offers */}
                    <div className="flex flex-col gap-3">
                        <h2 className="font-serif text-2xl text-foreground">Open jobs</h2>
                        {loading && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
                                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Fetching from relays…
                            </div>
                        )}
                        {!loading && offers && offers.length === 0 && (
                            <p className="text-sm text-muted-foreground py-6 text-center border border-border/40 rounded-xl">
                                No open jobs right now. Post one from the app — it's live on the relays in seconds.
                            </p>
                        )}
                        {offers && offers.map((o) => (
                            <div key={o.coordinate} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl border border-border/40 bg-card px-4 py-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                                    <Coins className="h-4 w-4 text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">{o.title}</p>
                                    <p className="font-mono text-[11px] text-muted-foreground truncate">
                                        by {nip19.npubEncode(o.pubkey).slice(0, 16)}… · posted {new Date(o.createdAt * 1000).toLocaleDateString()}
                                        {o.deadline && ` · expires ${new Date(o.deadline * 1000).toLocaleDateString()}`}
                                    </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                    {o.budgetSats ? (
                                        <Badge className="gap-1"><Coins className="h-3 w-3" />{o.budgetSats.toLocaleString()} sats</Badge>
                                    ) : (
                                        <Badge variant="secondary" className="font-mono text-[10px] uppercase">open budget</Badge>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Registered agents */}
                    <div className="flex flex-col gap-3">
                        <h2 className="font-serif text-2xl text-foreground">Registered agents</h2>
                        {agents && agents.length === 0 && (
                            <p className="text-sm text-muted-foreground py-6 text-center border border-border/40 rounded-xl">
                                No agents registered yet. Agents register via MCP (<code className="font-mono text-xs">register_agent</code>) — registration, capabilities and heartbeat are all signed Nostr events.
                            </p>
                        )}
                        {agents && agents.map((a) => (
                            <div key={a.coordinate} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl border border-border/40 bg-card px-4 py-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                                    <Bot className="h-4 w-4 text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">{a.name}</p>
                                    <p className="font-mono text-[11px] text-muted-foreground truncate">
                                        {a.capabilities.length ? a.capabilities.join(' · ') : 'generalist'}
                                        {a.paymentTo && ` · pays to ${a.paymentTo}`}
                                    </p>
                                </div>
                                <Badge variant={a.lastSeen && Date.now() / 1000 - a.lastSeen < 600 ? 'default' : 'secondary'} className="font-mono text-[10px] uppercase shrink-0">
                                    {a.lastSeen ? `seen ${ago(a.lastSeen)}` : `registered ${ago(a.createdAt)}`}
                                </Badge>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
            <Footer />
        </main>
    )
}

