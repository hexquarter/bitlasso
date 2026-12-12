"use client"

import { useRef } from "react"
import { useInView } from "@/hooks/use-in-view"
import { Bot, BadgeCheck, Coins, Globe2, ShieldOff } from "lucide-react"

const problems = [
  {
    title: "Agents have no provenance",
    description: "When software does the work, nothing answers the trust question: did the agent actually deliver? Screenshots and self-reports prove nothing.",
  },
  {
    title: "Reputation is platform-owned",
    description: "Freelance history lives inside marketplaces. Leave the platform, lose the proof — your track record isn't yours.",
  },
  {
    title: "Trust is a middleman business",
    description: "Escrow services, rating platforms and verification SaaS all rent you your own reputation back, for a fee.",
  },
]

const differentiators = [
  {
    icon: BadgeCheck,
    title: "Signed & portable",
    description: "Receipts are Nostr events signed with your key. Your track record travels with you, across every app and relay.",
  },
  {
    icon: Bot,
    title: "Agent-native",
    description: "Ships as an MCP server. Claude, or any MCP client, can issue and verify receipts out of the box.",
  },
  {
    icon: Coins,
    title: "Anchored to bitcoin",
    description: "Satoshis received, lightning payment hashes, on-chain refs — value delivered is value recorded.",
  },
  {
    icon: Globe2,
    title: "Backendless",
    description: "Data lives on public relays. No server, no database, no custody. Nothing to trust except signatures.",
  },
  {
    icon: ShieldOff,
    title: "Zero trust required",
    description: "Verification is pure cryptography, offline. Anyone can check a receipt — no API keys, no platform.",
  },
]

export function WhyBitlassoSection() {
  const ref = useRef<HTMLDivElement>(null)
  const isInView = useInView(ref, { once: true, margin: "-80px" })

  return (
    <section id="problem" className="relative border-t border-border/40 px-4 sm:px-10 py-20 md:py-40 lg:px-16 bg-white">
      <div ref={ref} className="mx-auto max-w-[90rem]">
        <div className="grid gap-20">
          <div className="space-y-10">
            <div className={`transition-all duration-1000 ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}>
              <p className="font-mono text-[11px] font-medium tracking-[0.2em] text-primary uppercase">Why BitLasso ?</p>
            </div>
            <div className={`transition-all duration-1000 delay-100 ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}>
              <h2 className="font-serif text-[clamp(2rem,4.5vw,3.75rem)] font-normal leading-[1.1] tracking-tight">
                The agent economy runs on trust nobody can verify.
              </h2>
            </div>

            {/* Problems grid */}
            <div className="mt-20 grid gap-3 md:grid-cols-3">
              {problems.map((problem, i) => {
                return (
                  <div
                    key={problem.title}
                    className={`group relative overflow-hidden rounded-2xl border border-border/40 bg-card p-8 transition-all duration-700 hover:border-border/80 hover:shadow-lg md:p-10 ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}
                  >
                    <div className="pointer-events-none absolute -right-6 -top-6 font-serif text-[8rem] font-bold leading-none text-primary/5">
                      {String(i + 1).padStart(2, "0")}
                    </div>
                    <div className="relative">
                      <h3 className="font-serif text-xl tracking-tight text-card-foreground">{problem.title}</h3>
                      <p className="mt-3 max-w-md text-[15px] leading-[1.7] text-muted-foreground">{problem.description}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="mt-24 text-center font-serif text-3xl leading-[1.3] tracking-tight text-foreground">
              <span className="text-primary">Work leaves a signature.</span>
              <br />
              Now the signature <span className="underline decoration-primary/40 underline-offset-8">is the proof.</span>
            </p>

            {/* Differentiators */}
            <div className="mx-auto mt-10 md:mt-20 flex max-w-4xl flex-col gap-3">
              {differentiators.map((item, i) => (
                <div
                  key={i}
                  className={`flex gap-5 rounded-2xl border border-border/40 bg-card p-6 transition-all duration-700 hover:border-primary/30 hover:shadow-lg ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
                    <item.icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex flex-col">
                    <h3 className="font-serif text-lg tracking-tight text-foreground">{item.title}</h3>
                    <p className="text-[15px] leading-[1.7] text-muted-foreground">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-14 flex justify-center">
              <div className="inline-flex items-center gap-3 rounded-full bg-card px-6 py-3 shadow-sm border border-border/40">
                <p className="text-sm text-muted-foreground">
                  For freelancers, agents, and everyone hiring them —
                  <span className="ml-1 font-medium text-primary">not speculation.</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
