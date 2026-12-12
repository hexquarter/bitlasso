import { useWallet } from "@/hooks/use-wallet"
import { AgentJobsPanel } from "@/components/dashboard/agent-jobs"

export const AgentJobsPage = () => {
    const { wallet } = useWallet()
    return (
        <div className="flex flex-col w-full gap-6 md:gap-10">
            <div className="flex flex-col gap-2">
                <p className="font-serif text-2xl md:text-3xl tracking-tight">Agent jobs</p>
                <p className="text-sm text-muted-foreground">Post bitcoin-budgeted work, pay embedded lightning addresses, and confirm deliveries in one click.</p>
            </div>
            {wallet && <AgentJobsPanel wallet={wallet} />}
        </div>
    )
}
