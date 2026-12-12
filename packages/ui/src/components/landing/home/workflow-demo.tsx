"use client"

import { useEffect, useRef, useState } from "react"
import { BadgeCheck, Bot, Coins, Megaphone, ShieldCheck, Zap } from "lucide-react"
import { useInView } from "@/hooks/use-in-view"

const STEP_MS = 2800

const steps = [
  {
    icon: Megaphone,
    label: "Job posted",
    title: "Translate README",
    detail: "5,000 sats budget · on public relays",
  },
  {
    icon: Bot,
    label: "Agent works",
    title: "record_paid_work",
    detail: "agent closes the loop over MCP",
  },
  {
    icon: Zap,
    label: "Receipt issued",
    title: "Payable ⚡ 5,000 sats",
    detail: "signed · payment embedded",
  },
  {
    icon: ShieldCheck,
    label: "Client confirms",
    title: "Countersigned ✓",
    detail: "two-party verified, forever",
  },
]

export function WorkflowDemo() {
  const ref = useRef<HTMLDivElement>(null)
  const isInView = useInView(ref, { once: false, margin: "-60px" })
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!isInView || !playing) return
    const t = setTimeout(() => setStep((s) => (s + 1) % steps.length), STEP_MS)
    return () => clearTimeout(t)
  }, [step, isInView, playing])

  const current = steps[step]

  return (
    <div ref={ref} className="mt-8 md:mt-12 rounded-2xl border border-border/40 bg-[#0f1017] overflow-hidden">
      {/* Player chrome */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-3 font-mono text-[11px] tracking-widest text-white/40 uppercase">BitLasso workflow — live demo</span>
        </div>
        <button
          onClick={() => setPlaying((p) => !p)}
          className="font-mono text-[11px] text-white/50 hover:text-white/80 transition-colors"
          aria-label={playing ? 'Pause demo' : 'Play demo'}
        >
          {playing ? '❚❚ pause' : '▶ play'}
        </button>
      </div>

      {/* Stage */}
      <div className="relative px-5 sm:px-8 py-10 sm:py-14 min-h-[300px] sm:min-h-[320px] flex flex-col sm:flex-row items-center gap-8 sm:gap-12">
        {/* Step rail (left on desktop) */}
        <div className="flex sm:flex-col gap-3 w-full sm:w-auto">
          {steps.map((s, i) => (
            <button
              key={s.label}
              onClick={() => { setStep(i); setPlaying(false) }}
              className={`flex items-center gap-2.5 rounded-full px-3 py-2 transition-all duration-300 ${
                i === step ? 'bg-primary text-white' : 'text-white/40 hover:text-white/70'
              }`}
            >
              <s.icon className="h-4 w-4 shrink-0" />
              <span className="font-mono text-[11px] tracking-wider uppercase whitespace-nowrap">{s.label}</span>
            </button>
          ))}
        </div>

        {/* The "screen": animated card for the current step */}
        <div className="flex-1 w-full flex items-center justify-center">
          <div key={step} className="animate-fade-up w-full max-w-md">
            <div className="rounded-2xl border border-white/15 bg-white p-6 sm:p-8 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-widest text-muted-foreground uppercase">
                  step {step + 1} / 4 · {current.label}
                </span>
                <current.icon className="h-4 w-4 text-primary" />
              </div>

              <p className="mt-4 font-serif text-2xl sm:text-3xl text-foreground">{current.title}</p>
              <p className="mt-2 text-sm text-muted-foreground">{current.detail}</p>

              {/* Step-specific flourish */}
              <div className="mt-6">
                {step === 0 && (
                  <div className="flex items-center gap-3 rounded-xl bg-muted/40 px-4 py-3">
                    <Coins className="h-4 w-4 text-[#f7931a]" />
                    <div className="flex-1 h-1.5 rounded-full bg-border overflow-hidden">
                      <div className="h-full rounded-full bg-[#f7931a] animate-[grow_1.2s_ease-out_forwards]" style={{ width: '100%' }} />
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">5,000</span>
                  </div>
                )}
                {step === 1 && (
                  <div className="rounded-xl bg-[#161822] p-3 font-mono text-[11px] leading-relaxed text-white/70">
                    <p><span className="text-primary">$</span> bitlasso-mcp <span className="text-white/40">record_paid_work</span></p>
                    <p className="text-green-400">✓ receipt signed · publishing…</p>
                  </div>
                )}
                {step === 2 && (
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-foreground">payment_to: agent@wallet ⚡</span>
                    <BadgeCheck className="h-4 w-4 text-primary" />
                  </div>
                )}
                {step === 3 && (
                  <div className="rounded-xl border border-green-500/30 bg-green-500/5 p-3 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-foreground">countersigned by client · kind 3079</span>
                    <ShieldCheck className="h-4 w-4 text-green-600" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-white/10">
        <div
          key={step + String(playing)}
          className="h-full bg-primary transition-[width] ease-linear"
          style={{ width: playing ? '100%' : '0%', transitionDuration: `${STEP_MS}ms` }}
        />
      </div>
    </div>
  )
}

// tiny keyframes used above
if (typeof document !== 'undefined' && !document.getElementById('workflow-demo-kf')) {
  const style = document.createElement('style')
  style.id = 'workflow-demo-kf'
  style.textContent = '@keyframes grow { from { width: 0% } to { width: 100% } }'
  document.head.appendChild(style)
}
