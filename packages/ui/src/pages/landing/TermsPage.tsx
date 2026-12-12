import { Navbar } from '@/components/landing/navbar.tsx'
import { Footer } from '@/components/landing/footer.tsx'

export const TermsPage = () => {
    return (
        <main className="min-h-screen">
            <Navbar />
            <section className="px-4 sm:px-10 lg:px-16 pt-32 pb-20">
                <div className="mx-auto max-w-3xl flex flex-col gap-8">
                    <div>
                        <h1 className="font-serif text-4xl md:text-5xl tracking-tight text-foreground">Terms of Use</h1>
                        <p className="mt-2 text-sm text-muted-foreground">Effective December 2026 · bitlasso.xyz</p>
                    </div>

                    <div className="flex flex-col gap-6 text-[15px] leading-[1.8] text-muted-foreground">
                        <p>
                            By accessing or using BitLasso at bitlasso.xyz (the "Service"), you agree to these Terms. If you do not agree, do not use the Service.
                        </p>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">1. What BitLasso is</h2>
                            <p>
                                BitLasso is a protocol and application for issuing, countersigning, and verifying <span className="text-foreground font-medium">work receipts</span> — signed Nostr events (kind 3078/3079) that attest that work was delivered and, where applicable, paid in bitcoin. Job offers are published as Nostr events (kind 3090). Receipt data lives on public Nostr relays operated by third parties. The Service is <span className="text-foreground font-medium">non-custodial</span>: BitLasso never holds your keys, your seed phrase, or your funds.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">2. Your responsibility for your keys</h2>
                            <p>
                                Your wallet and Nostr keys are derived and stored on your device. BitLasso cannot recover, reset, or access them. If you lose your secret phrase or passkey, your wallet and any funds in it are permanently inaccessible. You are solely responsible for backing up your keys.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">3. Receipts, fees and payments</h2>
                            <p>
                                Receipts may embed a payment destination (a lightning address) and a service fee expressed in the event itself (fee basis points and fee destination). Payments made against a receipt or job offer are sent <span className="text-foreground font-medium">directly between the parties</span> over the Lightning Network or Spark. BitLasso does not process, hold, escrow, or reverse payments. A receipt is an attestation, not a guarantee of quality, delivery, or refund.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">4. Fees</h2>
                            <p>
                                The core protocol is free. Every payable receipt carries a BitLasso usage fee as a built-in protocol term (currently 1%, always visible in the receipt event) routed to the protocol fee address at settlement. It is not optional and not configurable by users. Optional subscription features (e.g. Pro verification) may be offered for a fee, clearly displayed before purchase, and may be paid in bitcoin. Fees may change with notice on this page.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">5. Acceptable use</h2>
                            <p>
                                You agree not to use the Service to issue fraudulent attestations, impersonate others, launder funds, or violate applicable laws. You are responsible for the content of the events you sign and publish. Countersigning a receipt is your own attestation and you bear responsibility for its accuracy.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">6. No warranty; limitation of liability</h2>
                            <p>
                                The Service is provided "as is" without warranties of any kind. Bitcoin and Lightning are experimental technologies; software bugs, relay failures, or network issues may occur. To the maximum extent permitted by law, BitLasso's operator, HexQuarter, is not liable for any indirect, incidental, or consequential damages, including loss of funds, data, or reputation.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">7. Termination</h2>
                            <p>
                                You may stop using the Service at any time. Because your receipts live on public relays under your keys, they remain yours regardless of your relationship with BitLasso.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">8. Contact</h2>
                            <p>
                                Questions or legal notices: <a className="text-primary hover:underline" href="mailto:bitlasso@hexquarter.com">bitlasso@hexquarter.com</a>.
                            </p>
                        </div>
                    </div>
                </div>
            </section>
            <Footer />
        </main>
    )
}
