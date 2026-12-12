import { Navbar } from '@/components/landing/navbar.tsx'
import { Footer } from '@/components/landing/footer.tsx'

export const PrivacyPage = () => {
    return (
        <main className="min-h-screen">
            <Navbar />
            <section className="px-4 sm:px-10 lg:px-16 pt-32 pb-20">
                <div className="mx-auto max-w-3xl flex flex-col gap-8">
                    <div>
                        <h1 className="font-serif text-4xl md:text-5xl tracking-tight text-foreground">Privacy Policy</h1>
                        <p className="mt-2 text-sm text-muted-foreground">Effective December 2026 · bitlasso.xyz</p>
                    </div>

                    <div className="flex flex-col gap-6 text-[15px] leading-[1.8] text-muted-foreground">
                        <p>
                            BitLasso is built to collect as little as possible. This policy explains what the Service touches — and, just as importantly, what it does not.
                        </p>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">1. What we do not collect</h2>
                            <p>
                                We never receive your secret phrase, passkey material, private keys, or wallet balances. We do not custody funds. We do not require your name, address, or identity documents. There is no BitLasso account.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">2. What is public by design</h2>
                            <p>
                                Work receipts, countersignatures, and job offers are <span className="text-foreground font-medium">signed Nostr events published to public relays</span>. Anyone can read them, including your receipt history, the amounts, and the pubkeys involved. This publicity is a core feature (verifiability), not an accident. Do not put information into receipts that you would not want to be public.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">3. What the app stores locally</h2>
                            <p>
                                Your secret phrase (encrypted at rest where supported) and wallet metadata are stored in your browser's local storage on your device only. Clearing your browser storage removes them — back up your secret phrase first.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">4. Analytics</h2>
                            <p>
                                The app uses PostHog to understand product usage (e.g. which features are used, funnel drop-off). Analytics identifiers are not your private keys and are not linked to your bitcoin funds by us. You can block analytics with any standard tracker blocker without losing functionality.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">5. Third parties</h2>
                            <p>
                                Using BitLasso involves third-party infrastructure that operates under their own policies: Nostr relays (store your published events), Spark/Lightning infrastructure (wallet and payment processing), and blockchain explorers (public bitcoin data). We do not send them anything beyond what your signed events and wallet operations require.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">6. Notifications & email</h2>
                            <p>
                                If you configure email, npub, or webhook notifications, the destination you enter is stored in your settings event (a signed Nostr event on relays) and used only to deliver settlement/receipt notifications you request.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">7. Changes</h2>
                            <p>
                                Updates will be posted at https://bitlasso.xyz with a revised effective date.
                            </p>
                        </div>

                        <div>
                            <h2 className="font-serif text-2xl text-foreground mb-2">8. Contact</h2>
                            <p>
                                Questions: <a className="text-primary hover:underline" href="mailto:bitlasso@hexquarter.com">bitlasso@hexquarter.com</a>.
                            </p>
                        </div>
                    </div>
                </div>
            </section>
            <Footer />
        </main>
    )
}
