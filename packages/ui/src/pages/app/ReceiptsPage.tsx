import { useWallet } from "@/hooks/use-wallet"
import { WorkReceiptsPanel } from "@/components/dashboard/work-receipts"

export const ReceiptsPage = () => {
    const { wallet } = useWallet()
    return (
        <div className="flex flex-col w-full gap-6 md:gap-10">
            <div className="flex flex-col gap-2">
                <p className="font-serif text-2xl md:text-3xl tracking-tight">Work receipts</p>
                <p className="text-sm text-muted-foreground">Your signed track record — issued automatically where possible, manually when needed.</p>
            </div>
            {wallet && <WorkReceiptsPanel wallet={wallet} />}
        </div>
    )
}
