import { ReputationLookup } from "@/components/dashboard/reputation-lookup"

export const ReputationAppPage = () => {
    return (
        <div className="flex flex-col w-full gap-6 md:gap-10">
            <div className="flex flex-col gap-2">
                <p className="font-serif text-2xl md:text-3xl tracking-tight">Reputation</p>
                <p className="text-sm text-muted-foreground">Verify any npub — yours, a client's, or an agent's — against public relays. Pure cryptography, no account needed.</p>
            </div>
            <ReputationLookup />
        </div>
    )
}
