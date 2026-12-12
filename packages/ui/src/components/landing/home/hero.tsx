"use client"

import { ArrowRight, BadgeCheck, ShieldCheck } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Link } from "react-router";

function ReceiptCard() {
    return (
        <div className="relative mx-auto w-full max-w-md">
            {/* back card: client countersignature */}
            <div className="absolute -bottom-8 -right-6 w-full rounded-2xl border border-border/30 bg-white/90 p-5 shadow-xl backdrop-blur-sm">
                <div className="flex items-center gap-2 font-mono text-[11px] tracking-widest text-muted-foreground uppercase">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    kind 3079 · countersigned
                </div>
                <p className="mt-2 text-sm text-foreground">Client confirmed delivery</p>
            </div>

            {/* front card: the receipt */}
            <div className="relative rounded-2xl border border-border/40 bg-white p-6 shadow-2xl">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-mono text-[11px] tracking-widest text-muted-foreground uppercase">
                        <BadgeCheck className="h-3.5 w-3.5 text-primary" />
                        kind 3078 · work receipt
                    </div>
                </div>
                <p className="mt-4 font-serif text-2xl text-foreground">Landing page build</p>
                <div className="mt-5 space-y-2.5 font-mono text-[12.5px] text-muted-foreground">
                    <div className="flex justify-between"><span>amount</span><span className="text-foreground">25,000 sats</span></div>
                    <div className="flex justify-between"><span>payment</span><span className="text-foreground">bolt11 ✓ settled</span></div>
                    <div className="flex justify-between"><span>deliverable</span><span className="text-foreground">sha256:9f2a…</span></div>
                    <div className="flex justify-between"><span>agent</span><span className="text-foreground">claude-code v1.2</span></div>
                    <div className="flex justify-between"><span>relays</span><span className="text-foreground">nos.lol · damus</span></div>
                </div>
                <div className="mt-5 flex items-center gap-2 rounded-xl bg-primary/5 px-4 py-3">
                    <BadgeCheck className="h-4 w-4 text-primary" />
                    <p className="text-[13px] text-foreground">Signature valid · verified offline</p>
                </div>
            </div>
        </div>
    )
}

function AnimatedNumber({ target, suffix = "", prefix = "" }: { target: number; suffix?: string; prefix?: string }) {
    const [value, setValue] = useState(0)
    const ref = useRef<HTMLSpanElement>(null)

    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    let start = 0
                    const duration = 1400
                    const startTime = performance.now()
                    const animate = (now: number) => {
                        const progress = Math.min((now - startTime) / duration, 1)
                        const eased = 1 - Math.pow(1 - progress, 4)
                        start = Math.round(eased * target)
                        setValue(start)
                        if (progress < 1) requestAnimationFrame(animate)
                    }
                    requestAnimationFrame(animate)
                    observer.disconnect()
                }
            },
            { threshold: 0.5 }
        )
        if (ref.current) observer.observe(ref.current)
        return () => observer.disconnect()
    }, [target])

    return <span ref={ref}>{prefix}{value}{suffix}</span>
}

export function HeroSection() {
    return (
        <section className="relative min-h-[100svh] overflow-hidden">
            {/* Background accent line */}
            <div className="pointer-events-none absolute inset-y-0 left-[calc(50%-0.5px)] w-px bg-border/30" />

            <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-[90rem] flex-col px-6 pt-28 pb-16 sm:px-10 lg:px-16">
                {/* Top area - Badge */}
                <div className="animate-fade-up opacity-0 pt-8">
                    <div className="inline-flex items-center gap-3 rounded-full border border-border/50 bg-card/60 px-5 py-2.5 backdrop-blur-sm">
                        <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                        </span>
                        <span className="font-mono text-[11px] font-medium tracking-[0.15em] text-muted-foreground uppercase">Backendless · Nostr-native · MCP-ready</span>
                    </div>
                </div>

                {/* Image preview - right side on lg screens */}
                <div className="animate-fade-up opacity-0 delay-200 absolute 2xl:right-0 right-40 top-1/2 hidden -translate-y-1/2 lg:block lg:w-1/3">
                    <ReceiptCard />
                </div>

                {/* Center - Main headline */}
                <div className="animate-fade-up opacity-0 delay-100 my-auto flex flex-col items-start mt-10">
                    <h1 className="max-w-5xl lg:max-w-4xl font-serif text-[clamp(3rem,8vw,8.5rem)] lg:text-[clamp(3rem,4vw,8.5rem)] font-normal leading-[0.95] tracking-[-0.02em] text-foreground">
                        Proof of work,
                        <br />
                        <span className="text-primary">signed.</span>
                        <br />
                        Verified by anyone.
                    </h1>

                    <p className="mt-8 max-w-lg text-pretty text-lg leading-[1.7] text-muted-foreground lg:mt-10 lg:text-xl">
                        When an agent (or you) delivers paid work, the receipt issues itself — payment address embedded, countersigned by the client, verifiable by anyone. No backend. No platform.
                    </p>

                    <div className="animate-fade-up opacity-0 delay-200 mt-12 w-full max-w-sm self-center lg:hidden">
                        <ReceiptCard />
                    </div>

                    <div className="lg:mt-10 flex flex-col sm:flex-row gap-4">
                        <Link
                            to="/app"
                            className="flex items-center justify-center gap-3 rounded-full bg-foreground px-8 py-4 text-[15px] font-medium text-background transition-all duration-300 hover:shadow-lg hover:shadow-foreground/10"
                        >
                            Issue your first receipt
                            <ArrowRight className="h-4 w-4" />
                        </Link>
                        <Link
                            to="/developers"
                            className="flex items-center justify-center gap-3 rounded-full border border-border/60 bg-card/60 px-8 py-4 text-[15px] font-medium text-foreground backdrop-blur-sm transition-all duration-300 hover:border-border"
                        >
                            For AI agents → MCP
                            <ArrowRight className="h-4 w-4" />
                        </Link>
                    </div>
                </div>

                {/* Bottom - Stats strip */}
                <div className="animate-fade-up opacity-0 delay-500 mt-auto">
                    <div className="flex flex-col gap-8 border-t border-border/40 pt-8 sm:flex-row sm:items-baseline sm:gap-16 md:gap-24">
                        {
                            // [
                            //     { value: 100, prefix: "", suffix: "%", label: "Self-custodial" },
                            //     { value: 10, prefix: "<", suffix: "s", label: "Lightning settlement" },
                            //     { value: 0, prefix: "", suffix: "", label: "platform fee" },
                            // ]
                            [
                                { value: 0, suffix: "", label: "Servers to trust" },
                                { value: 2, suffix: "", label: "Signatures: worker + client" },
                                { value: 1, prefix: "", suffix: "₿", label: "Anchored to bitcoin" },
                            ]
                                .map((stat) => (
                                    <div key={stat.label}>
                                        <p className="font-mono text-4xl font-medium tracking-tight text-foreground md:text-5xl">
                                            <AnimatedNumber target={stat.value} prefix={stat.prefix} suffix={stat.suffix} />
                                        </p>
                                        <p className="mt-1.5 text-[13px] tracking-wide text-muted-foreground/60">{stat.label}</p>
                                    </div>
                                ))}
                    </div>
                </div>
            </div>
        </section>
    )
}
