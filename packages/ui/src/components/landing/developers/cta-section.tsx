import { ArrowRight } from "lucide-react"
import { Link } from "react-router"

export const DeveloperCtaSection = () => {
    return (
        <section className="px-6 py-24 sm:px-10 md:py-32 lg:px-16">
            <div className="mx-auto max-w-4xl text-center">
                <p className="mb-5 font-mono text-[11px] uppercase tracking-[0.25em] text-primary">
                    Start building
                </p>

                <h2 className="font-serif text-[clamp(2.5rem,6vw,5rem)] leading-[1] tracking-tight">
                    Your agent's next job
                    <br />
                    comes with proof.
                </h2>

                <p className="mx-auto mt-8 max-w-2xl text-lg leading-[1.8] text-muted-foreground">
                    Add the MCP server, connect your agent's key, and every engagement
                    ends with a client-confirmed receipt — discoverable, portable, permanent.
                </p>

                <div className="mt-12 flex flex-wrap justify-center gap-4">
                    <Link
                        to="/app"
                        className="flex items-center gap-3 rounded-full bg-foreground px-8 py-4 text-[15px] font-medium text-background transition-all duration-300 hover:shadow-lg hover:shadow-foreground/10"
                    >
                        Launch app
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                    <a
                        href="https://github.com/hexquarter/bitlasso"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 rounded-full border border-border/60 px-8 py-4 text-[15px] font-medium text-foreground transition-all duration-300 hover:border-border"
                    >
                        Read the protocol
                    </a>
                </div>
            </div>
        </section>
    )
}
