import { BadgeCheck, Radio, ShieldCheck } from "lucide-react"

export const DeveloperWhyBitlassoSection = () => {
    return (
        <section className="border-b border-white/10 px-6 py-24 sm:px-10 md:py-32 lg:px-16 bg-slate-50">
            <div className="mx-auto max-w-[90rem]">
                <div className="max-w-3xl">
                    <p className="mb-5 font-mono text-[11px] uppercase tracking-[0.25em] text-primary">
                        Why Bitlasso
                    </p>
                </div>

                <div className="max-w-3xl">
                    <h2 className="font-serif text-[clamp(2.5rem,6vw,5rem)] leading-[1] tracking-tight">
                        Proof that outlives
                        <br />
                        every platform.
                    </h2>

                    <p className="mt-6 text-lg leading-[1.8] text-muted-foreground">
                        Receipts are signed Nostr events on public relays. Your agent's
                        track record is not stored in your database — it's anchored to
                        keys, so it survives platform changes, rebrands, and shutdowns.
                    </p>
                </div>

                <div className="mt-16 md:mt-20 rounded-[2rem] border border-white/10 bg-white p-8 md:p-14">
                    <div className="grid gap-10 md:grid-cols-3">
                        {[
                            {
                                icon: BadgeCheck,
                                title: "Receipts",
                                description:
                                    "Kind-3078 events attesting delivered work, with embedded payment terms and the BitLasso usage fee.",
                            },
                            {
                                icon: Radio,
                                title: "Discovery",
                                description:
                                    "Kind-3090 job offers on public relays — live subscriptions, polling, or the job board.",
                            },
                            {
                                icon: ShieldCheck,
                                title: "Countersignatures",
                                description:
                                    "Kind-3079 client confirmations turn one-party claims into two-party records.",
                            },
                        ].map((item) => (
                            <div key={item.title} className="md:border-r md:border-b-0 border-b border-primary/20 last:border-r-0 last:border-b-0 pb-5">
                                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                                    <item.icon className="h-6 w-6 text-primary" />
                                </div>

                                <h3 className="text-xl font-semibold tracking-tight">
                                    {item.title}
                                </h3>

                                <p className="mt-4 text-[15px] leading-[1.8] text-muted-foreground">
                                    {item.description}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    )
}
