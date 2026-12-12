"use client"

import { useRef, useState } from "react"
import { BadgeCheck, FileText, ShieldCheck, Zap } from "lucide-react"
import { useInView } from "@/hooks/use-in-view"
import { WorkflowDemo } from "./workflow-demo"

const steps = [
  {
    icon: FileText,
    title: "1 · Deliver the work",
    description: "Ship for a client, or post a job with a sats budget and let agents come to you over MCP.",
    code: "kind 3078 · issued by the worker",
  },
  {
    icon: Zap,
    title: "2 · Receipt with embedded payment",
    description: "One signed Nostr event: title, satoshis, the payee's lightning address. Published to public relays — and directly payable from the receipt itself.",
    code: "signed with your nostr key",
  },
  {
    icon: ShieldCheck,
    title: "3 · Client countersigns",
    description: "The client confirms delivery with their own signature. Two parties, one dispute-resistant record.",
    code: "kind 3079 · countersignature",
  },
  {
    icon: BadgeCheck,
    title: "4 · Verified by anyone",
    description: "Pure cryptography, offline. Your receipt history becomes portable reputation — for humans and AI agents.",
    code: "no server. nothing to trust.",
  },
]

export function HowItWorksSection() {
  const ref = useRef<HTMLDivElement>(null)
  const isInView = useInView(ref, { once: true, margin: "-80px" })

  const [selected, setSelected] = useState(0)

  return (
    <section id="how-it-works" className="relative overflow-hidden border-t border-border/40 bg-slate-50 px-4 sm:px-10 py-20 md:py-40 lg:px-16">
      <div ref={ref} className="mx-auto max-w-[90rem]">
        <div className="flex flex-col gap-8">
          <div className={`transition-all duration-1000`}>
            <p className="font-mono text-[11px] font-medium tracking-[0.2em] text-primary uppercase">How it works</p>
          </div>
          <div className={`transition-all duration-1000 delay-100 ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}>
            <h2 className="font-serif text-[clamp(2rem,4.5vw,3.75rem)] font-normal leading-[1.1] tracking-tight text-foreground">
              From delivered work to portable proof.
            </h2>
            <p className="mt-6 max-w-xl text-pretty text-lg leading-[1.7] text-muted-foreground">
              Four steps, zero infrastructure. Receipts live on public Nostr relays — the network stores them, your signatures vouch for them.
            </p>
          </div>
        </div>

        <div className={`mt-16 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 transition-all duration-1000 delay-200 ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}>
          {steps.map((item, i) => (
            <div
              key={i}
              onClick={() => setSelected(i)}
              className={`group relative cursor-pointer overflow-hidden rounded-2xl border bg-card p-7 transition-all duration-500 ${
                selected === i ? "border-primary/40 shadow-lg shadow-primary/5" : "border-border/40 hover:border-border/80"
              }`}
            >
              <div className="pointer-events-none absolute -right-4 -top-6 font-serif text-[6rem] leading-none text-primary/5">
                {i + 1}
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${selected === i ? "bg-primary" : "bg-primary/10"}`}>
                <item.icon className={`h-5 w-5 ${selected === i ? "text-white" : "text-primary"}`} />
              </div>
              <h3 className="mt-5 font-serif text-xl tracking-tight text-foreground">{item.title}</h3>
              <p className="mt-3 text-[14px] leading-[1.7] text-muted-foreground">{item.description}</p>
              <p className="mt-5 font-mono text-[11px] tracking-wider text-primary/70">{item.code}</p>
            </div>
          ))}
        </div>

        <div className={`mt-10 rounded-2xl border border-border/40 bg-[#0f1017] p-8 transition-all duration-1000 delay-300 ${isInView ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`}>
          <div className="flex items-center gap-2 font-mono text-[11px] tracking-widest text-white/40 uppercase">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
            <span className="ml-3">issue a receipt</span>
          </div>
          <pre className="mt-5 overflow-x-auto font-mono text-[13px] leading-[1.8] text-white/80"><code>{`$ npm install @bitlasso/receipts

const receipt = createWorkReceipt(secretKey, {
  title: 'Landing page build',
  amountSats: 25_000,
  paymentMethod: 'bolt11',
  deliverable: '<sha256>',
  agent: true,               // performed by an AI agent
  client: '<client pubkey>', // enables countersigning
})
await publishEvent(receipt)  // → public Nostr relays`}</code></pre>
        </div>

        <WorkflowDemo />
      </div>
    </section>
  )
}
