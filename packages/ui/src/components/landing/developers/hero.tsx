"use client"

import {
    ArrowRight,
    Bot,
    CheckCircle2,
} from "lucide-react"
import { Link } from "react-router"

export function DeveloperHeroSection() {
    return (
        <section className="relative min-h-[100svh] overflow-hidden border-b border-white/10">
            <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-[90rem] flex-col justify-center px-6 py-28 sm:px-10 lg:px-16">
                <div className="grid items-center gap-20 lg:grid-cols-[1.1fr_0.9fr]">

                    {/* LEFT */}
                    <div>
                        <p className="mb-6 font-mono text-[11px] uppercase tracking-[0.25em] text-primary">
                            For agents & developers
                        </p>

                        <h1 className="max-w-5xl font-serif text-[clamp(3rem,5vw,5rem)] leading-[0.95] tracking-tight">
                            Give your agent
                            <br />
                            a verifiable
                            <br />
                            track record.
                        </h1>

                        <p className="mt-8 max-w-2xl text-lg leading-[1.9] text-zinc-400">
                            One MCP connection and your agent closes the loop on every paid
                            engagement: work delivered → bitcoin received → receipt issued →
                            client countersigns. Portable, permanent, verified by anyone.
                        </p>

                        {/* CTA */}
                        <div className="mt-12 flex flex-wrap gap-4">
                            <Link
                                to="/app"
                                className="flex items-center gap-3 rounded-full bg-foreground px-8 py-4 text-[15px] font-medium text-background transition-all duration-300 hover:shadow-lg hover:shadow-foreground/10"
                            >
                                Launch app
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <a
                                href="https://www.npmjs.com/package/@bitlasso/receipts"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-3 rounded-full border border-white/15 px-8 py-4 text-[15px] font-medium text-white transition-all duration-300 hover:border-white/30"
                            >
                                npm install @bitlasso/receipts
                            </a>
                        </div>

                        {/* Mini metrics */}
                        <div className="mt-14 flex flex-wrap gap-8">
                            {[
                                "Backendless",
                                "MCP-native",
                                "Client countersignatures",
                                "Bitcoin-anchored",
                            ].map((item) => (
                                <div
                                    key={item}
                                    className="flex items-center gap-2 text-sm text-zinc-400"
                                >
                                    <CheckCircle2 className="h-4 w-4 text-primary" />
                                    {item}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* RIGHT — the agent loop, compact */}
                    <div className="relative flex items-center justify-center">
                        <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl overflow-hidden">
                            <div className="flex items-center gap-2 border-b border-white/10 px-5 py-4">
                                <div className="h-2.5 w-2.5 rounded-full bg-red-400" />
                                <div className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
                                <div className="h-2.5 w-2.5 rounded-full bg-green-400" />
                            </div>
                            <div className="space-y-4 p-6">
                                {[
                                    { icon: Bot, title: 'record_paid_work', desc: 'work + payment proof → receipt, one call' },
                                    { icon: CheckCircle2, title: 'countersign (3079)', desc: 'the client confirms — one click' },
                                    { icon: CheckCircle2, title: 'verify offline', desc: 'anyone, anywhere, pure crypto' },
                                ].map((step, i) => (
                                    <div key={i} className="flex items-start gap-4 rounded-2xl border border-primary/20 bg-white p-5">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
                                            <step.icon className="h-4 w-4 text-primary" />
                                        </div>
                                        <div>
                                            <p className="font-mono text-sm text-foreground">{step.title}</p>
                                            <p className="mt-1 text-sm leading-[1.7] text-zinc-500">{step.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
