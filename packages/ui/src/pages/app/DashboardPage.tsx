import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { useWallet } from "@/hooks/use-wallet"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { WalletCard } from "@/components/dashboard/wallet-card"
import { WorkReceiptsPanel } from "@/components/dashboard/work-receipts"
import { AgentJobsPanel } from "@/components/dashboard/agent-jobs"
import { type Asset } from "@/components/dashboard/send"
import { send } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertTriangleIcon, MoreHorizontal, Wallet2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

import type { Wallet as WalletType, BreezPayment, SparkPayment } from "@bitlasso/sdk"
import { fetchSettings, RelayConfig } from "@bitlasso/sdk"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useNavigate } from "react-router"
import { IconMessageDollar } from "@tabler/icons-react"
import { usePostHog } from "@posthog/react"

export const DashboardPage = () => {
    const relayConfig = new RelayConfig({ dev: import.meta.env.DEV })
    const { wallet } = useWallet()
    const navigate = useNavigate()
    const posthog = usePostHog()
    void posthog

    const hasSecuredMnemonic = localStorage.getItem('BITLASSO_SECURED_MNEMONIC') || 'false'

    const [satsBalance, setSatsBalance] = useState(0n)
    const [addresses, setAddresses] = useState<{ btc: string, ln: string, spark: string } | null>(null)
    const [price, setPrice] = useState(0)
    const [walletHistory, setWalletHistory] = useState<SparkPayment[]>([])
    const [notifSettingAlert, setNotifSettingAlert] = useState(false)
    const [walletLoading, setWalletLoading] = useState(true)
    const [walletHistoryLoading, setWalletHistoryLoading] = useState(true)
    const [isSyncing, setIsSyncing] = useState(false)

    const listenersAttached = useRef(false)
    const priceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

    useEffect(() => {
        if (!wallet) return

        // Only attach listeners once per wallet instance
        if (!listenersAttached.current) {
            const refreshBalance = async () => {
                await updateBalance(wallet)

                const payments = await wallet.listPayments()
                setWalletHistory(payments)
            }
            const onPaymentPending = (payment: BreezPayment) => {
                setIsSyncing(true)
                if (payment.paymentType == 'receive') {
                    toast.info(`Payment incoming. Waiting for confirmation...`)
                }
            }

            const onPaymentSent = async (payment: BreezPayment) => {
                toast.success(`Sent ${payment.amount} sats`)
                setIsSyncing(true) // synced event will clear this + refresh balance
                await updateBalance(wallet)
                setIsSyncing(false)
            }

            const onPaymentReceived = async (payment: BreezPayment) => {
                setIsSyncing(true)
                toast.success(`Received payment of ${Number(payment.amount)} sats`)
                await updateBalance(wallet)
                setIsSyncing(false)
            }

            const onPaymentFailed = async (_payment: BreezPayment) => {
                setIsSyncing(false)
            }

            const onSynced = async () => {
                await refreshBalance()
                setIsSyncing(false)
            }

            wallet.on('synced', onSynced)
            wallet.on('paymentPending', onPaymentPending)
            wallet.on('paymentReceived', onPaymentReceived)
            wallet.on('paymentSent', onPaymentSent)
            wallet.on('paymentFailed', onPaymentFailed)

            listenersAttached.current = true

            // Cleanup: remove listeners when wallet changes or component unmounts
            return () => {
                wallet.off('synced', onSynced)
                wallet.off('paymentReceived', onPaymentReceived)
                wallet.off('paymentSent', onPaymentSent)
                wallet.off('paymentPending', onPaymentPending)
                wallet.off('paymentFailed', onPaymentFailed)

                listenersAttached.current = false

                if (priceIntervalRef.current) {
                    clearInterval(priceIntervalRef.current)
                    priceIntervalRef.current = null
                }
            }
        }

    }, [wallet])

    useEffect(() => {
        if (!wallet) return

        fetchData(wallet).then(priceInterval => {
            priceIntervalRef.current = priceInterval
        })

        void (async () => {
            const userSettings = await fetchSettings(relayConfig, wallet)
            if (!userSettings?.notification || (userSettings.notification.email == undefined && userSettings.notification.npub == undefined)) {
                setNotifSettingAlert(true)
            }
        })()
    }, [wallet])

    const currency = localStorage.getItem('BITLASSO_CURRENCY') || 'USD'

    const updateBalance = async (wallet: WalletType) => {
        const balance = await wallet.getBalance()
        setSatsBalance(balance.balance)
    }

    const fetchData = async (wallet: WalletType) => {
        void (async () => {
            const [btc, spark, ln] = await Promise.all([
                wallet.getBitcoinAddress(),
                wallet.getSparkAddress(),
                wallet.getLightningAddress(),
            ])
            setAddresses({ btc, spark, ln })
        })()

        void (async () => {
            await updateBalance(wallet)
            const payments = await wallet.listPayments()
            setWalletHistory(payments)
            setWalletHistoryLoading(false)
            setWalletLoading(false)
        })()

        void (async () => {
            const prices = await wallet.fetchPrices()
            const p = prices.find(p => p.currency.toUpperCase() == currency.toUpperCase())
            if (p) {
                setPrice(p.value)
            }
        })()

        const priceInterval = setInterval(async () => {
            const prices = await wallet.fetchPrices()
            const p = prices.find(p => p.currency.toUpperCase() == currency.toUpperCase())
            if (p) setPrice(p.value)
        }, 60_000)

        // Return it so it can be cleared
        return priceInterval
    }

    const handleSend = async (method: 'spark' | 'lightning' | 'bitcoin', asset: Asset, amount: number, recipient: string) => {
        if (!wallet) return
        await send(wallet, asset, amount, recipient, method)
    }

    return (
        <div className="flex flex-col w-full gap-6 md:gap-10">
            <div className="flex flex-col gap-2">
                <div className="flex flex-col gap-4 md:justify-between md:flex-row">
                    <div className="flex flex-col gap-2">
                        <p className="font-serif text-2xl md:text-3xl tracking-tight">Your receipts, your reputation.</p>
                        <p className="text-sm text-muted-foreground">Issue receipts automatically, post jobs for agents, and confirm deliveries — all without a platform.</p>
                    </div>
                </div>
                {hasSecuredMnemonic == 'false' && <Alert className="py-5">
                    <AlertTriangleIcon />
                    <AlertTitle>Secure your wallet before going live</AlertTitle>
                    <AlertDescription className="flex flex-col gap-2">
                        <p>
                            <span className="italic text-primary">Your secret phrase has not been saved yet. </span>
                            <span>If you lose access to this device, your funds cannot be recovered by anyone — including us.</span>
                        </p>
                        <div><Button variant='outline' className="h-4 text-xs p-4 mt-0" onClick={() => navigate('/app/settings')}>Export your secret phrase</Button></div>
                    </AlertDescription>
                </Alert>}
                {notifSettingAlert && <Alert className="py-5">
                    <IconMessageDollar />
                    <AlertTitle>Be notified when you're paid</AlertTitle>
                    <AlertDescription className="flex flex-col gap-2">
                        <div className="flex flex-col">
                            <p>You can activate notifications to get updates when a receipt is countersigned or a payment arrives.</p>
                        </div>
                        <div><Button variant='outline' className="h-4 text-xs p-4 mt-0" onClick={() => navigate('/app/settings')}>Enable notifications</Button></div>
                    </AlertDescription>
                </Alert>}
            </div>

            {/* Core: work receipts */}
            {wallet && <WorkReceiptsPanel wallet={wallet} />}

            {/* Core: agent jobs with embedded payment */}
            {wallet && <AgentJobsPanel wallet={wallet} />}

            {/* Wallet */}
            <div className="w-full">
                {walletLoading && <Card className="h-full">
                    <CardHeader className="font-mono uppercase tracking-wider text-gray-500 text-xs flex justify-between items-center">
                        <div className="flex gap-2 items-center">
                            <div className="bg-primary/10 p-3 rounded-full items-center"><Wallet2 className="h-4 w-4 text-primary" /></div>
                            Wallet
                        </div>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <div className="flex gap-1 items-center">
                                    <Button variant="ghost" className="h-8 w-8 p-0 rounded-full">
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                    <span className="sr-only">Open menu</span>
                                </div>
                            </DropdownMenuTrigger>
                        </DropdownMenu>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-5">
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-9 w-1/5" />
                            <Skeleton className="h-5 w-1/4" />
                        </div>
                        <div className="flex gap-2">
                            <Skeleton className="h-10 w-10" />
                            <Skeleton className="h-10 w-10" />
                        </div>
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-50 w-full" />
                        </div>
                    </CardContent>
                </Card>
                }
                {!walletLoading && wallet && addresses &&
                    <WalletCard
                        isSyncing={isSyncing}
                        addresses={addresses}
                        satsBalance={Number(satsBalance)}
                        price={price}
                        currency={currency}
                        onSend={handleSend}
                        payments={walletHistory}
                        wallet={wallet}
                        walletHistoryLoading={walletHistoryLoading}
                    />}
            </div>
        </div>
    )
}
