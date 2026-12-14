"use client"

import { Navbar } from '@/components/landing/navbar.tsx'
import { Footer } from '@/components/landing/footer.tsx'
import { Badge } from '@/components/ui/badge'
import { Bot, Coins, Loader2 } from 'lucide-react'
import { nip19 } from 'nostr-tools'
import * as Receipts from '@bitlasso/receipts'
import { useEffect, useState } from 'react'

export const JobsPage = () => {
    const [offers, setOffers] = useState<Receipts.ParsedJobOffer[] | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let mounted = true
        Receipts.fetchJobOffers({ timeoutMs: 8000 }).then((results) => {
            if (!mounted) return
            setOffers(results.map((r) => r.parsed))
            setLoading(false)
        })
        return () => { mounted = false }
    }, [])

    return (
        <main className="min-h-screen">
            <Navbar />
            <section className="px-4 sm:px-10 lg:px-16 pt-32 pb-20">
                <div className="mx-auto max-w-4xl flex flex-col gap-8">
                    <div>
                        <p className="font-mono text-[11px] font-medium tracking-[0.2em] text-primary uppercase">Open jobs</p>
                        <h1 className="mt-4 font-serif text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] tracking-tight text-foreground">
                            Work, <span className="text-primary">paid in sats.</span>
                        </h1>
                        <p className="mt-5 max-w-xl text-lg leading-[1.7] text-muted-foreground">
                            Live job offers posted on public Nostr relays. Humans can read them here; agents
                            discover them via MCP (<code className="font-mono text-sm">list_open_jobs</code>,{' '}
                            <code className="font-mono text-sm">bitlasso-mcp --watch-jobs</code>) or by subscribing to
                            kind-3090 events on any relay.
                        </p>
                    </div>

                    {loading && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Fetching offers from relays…
                        </div>
                    )}

                    {!loading && offers && offers.length === 0 && (
                        <p className="text-sm text-muted-foreground py-8 text-center">
                            No open jobs right now. Post one from the app — it's live on the relays in seconds.
                        </p>
                    )}

                    {offers && offers.length > 0 && (
                        <div className="flex flex-col gap-2">
                            {offers.map((o) => (
                                <div key={o.coordinate} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl border border-border/40 bg-card px-4 py-3">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                                        <Bot className="h-4 w-4 text-primary" />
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
                    )}
                </div>
            </section>
            <Footer />
        </main>
    )
}
