import { useWallet } from "@/hooks/use-wallet"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useNavigate } from "react-router"
import { IconMessageDollar } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { BadgeCheck, Bot, Megaphone, Wallet2 } from "lucide-react"

/** Overview: the entry point of the admin. Deep work lives in the section pages. */
export const DashboardPage = () => {
    const navigate = useNavigate()
    const posthog = usePostHogSoft()
    const { wallet } = useWallet()
    const hasSecuredMnemonic = localStorage.getItem('BITLASSO_SECURED_MNEMONIC') || 'false'

    const [notifSettingAlert, setNotifSettingAlert] = useState(false)

    useEffect(() => {
        if (!wallet) return
        void (async () => {
            const userSettings = await import("@bitlasso/sdk").then(m => m.fetchSettings(new m.RelayConfig({ dev: import.meta.env.DEV }), wallet))
            if (!userSettings?.notification || (userSettings.notification.email == undefined && userSettings.notification.npub == undefined)) {
                setNotifSettingAlert(true)
            }
        })()
    }, [wallet])

    return (
        <div className="flex flex-col w-full gap-6 md:gap-10">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div className="flex flex-col gap-2">
                    <p className="font-serif text-2xl md:text-3xl tracking-tight">Overview</p>
                    <p className="text-sm text-muted-foreground">Every piece of paid work becomes a receipt. Here's where it all starts.</p>
                </div>
            </div>

            {hasSecuredMnemonic == 'false' && <Alert className="py-5">
                <AlertTriangleIconSoft />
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

            {/* Quick actions */}
            <div className="grid gap-3 sm:grid-cols-3">
                {[
                    {
                        title: 'Work receipts',
                        description: 'Your track record — auto-issued where possible, verified by anyone.',
                        icon: BadgeCheck,
                        to: '/app/receipts',
                    },
                    {
                        title: 'Agent jobs',
                        description: 'Post a sats-budgeted job; agents deliver and issue payable receipts.',
                        icon: Bot,
                        to: '/app/agent-jobs',
                    },
                    {
                        title: 'Reputation',
                        description: 'Check any npub — yours, a client\'s, or an agent\'s — against public relays.',
                        icon: Megaphone,
                        to: '/app/reputation',
                    },
                ].map((c) => (
                    <button
                        key={c.to}
                        onClick={() => { navigate(c.to); void posthog?.capture('dashboard_quick_action', { to: c.to }) }}
                        className="group text-left rounded-2xl border border-border/40 bg-card p-6 transition-all duration-300 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
                    >
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                            <c.icon className="h-4 w-4 text-primary" />
                        </div>
                        <p className="mt-4 font-serif text-lg text-foreground">{c.title}</p>
                        <p className="mt-1.5 text-sm leading-[1.6] text-muted-foreground">{c.description}</p>
                    </button>
                ))}
            </div>

            {/* Wallet mini-summary */}
            {wallet && <WalletSummary />}
        </div>
    )
}

import { AlertTriangleIcon } from "lucide-react"
import { WalletCard } from "@/components/dashboard/wallet-card"
import { send } from "@/lib/utils"
import type { SparkPayment } from "@bitlasso/sdk"
import { usePostHog } from "@posthog/react"

/** posthog hook that tolerates missing provider (defensive). */
function usePostHogSoft() {
    try {
        return usePostHog()
    } catch {
        return null
    }
}

function AlertTriangleIconSoft() {
    return <AlertTriangleIcon />
}

function WalletSummary() {
    const { wallet } = useWallet()
    const navigate = useNavigate()
    const currency = localStorage.getItem('BITLASSO_CURRENCY') || 'USD'

    const [satsBalance, setSatsBalance] = useState(0n)
    const [addresses, setAddresses] = useState<{ btc: string, ln: string, spark: string } | null>(null)
    const [price, setPrice] = useState(0)
    const [walletHistory, setWalletHistory] = useState<SparkPayment[]>([])
    const [walletLoading, setWalletLoading] = useState(true)
    const [walletHistoryLoading, setWalletHistoryLoading] = useState(true)
    const [isSyncing, setIsSyncing] = useState(false)

    const listenersAttached = useRef(false)

    useEffect(() => {
        if (!wallet) return
        if (listenersAttached.current) return

        const refresh = async () => {
            const balance = await wallet.getBalance()
            setSatsBalance(balance.balance)
            const payments = await wallet.listPayments()
            setWalletHistory(payments)
        }
        const onPaymentSent = async () => {
            toast.success('Payment sent')
            setIsSyncing(true)
            await refresh()
            setIsSyncing(false)
        }
        const onPaymentReceived = async () => {
            setIsSyncing(true)
            await refresh()
            setIsSyncing(false)
        }
        const onSynced = async () => {
            await refresh()
            setIsSyncing(false)
        }

        wallet.on('synced', onSynced)
        wallet.on('paymentSent', onPaymentSent)
        wallet.on('paymentReceived', onPaymentReceived)
        listenersAttached.current = true

        return () => {
            wallet.off('synced', onSynced)
            wallet.off('paymentSent', onPaymentSent)
            wallet.off('paymentReceived', onPaymentReceived)
            listenersAttached.current = false
        }
    }, [wallet])

    useEffect(() => {
        if (!wallet) return
        void (async () => {
            const [btc, spark, ln] = await Promise.all([
                wallet.getBitcoinAddress(),
                wallet.getSparkAddress(),
                wallet.getLightningAddress(),
            ])
            setAddresses({ btc, spark, ln })
            const balance = await wallet.getBalance()
            setSatsBalance(balance.balance)
            const payments = await wallet.listPayments()
            setWalletHistory(payments)
            setWalletHistoryLoading(false)
            setWalletLoading(false)
        })()
        const p = async () => {
            const prices = await wallet.fetchPrices()
            const found = prices.find(x => x.currency.toUpperCase() == currency.toUpperCase())
            if (found) setPrice(found.value)
        }
        void p()
    }, [wallet])

    if (walletLoading || !addresses) return null

    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
                <p className="font-serif text-xl text-foreground flex items-center gap-2"><Wallet2 className="h-4 w-4 text-primary" />Wallet</p>
                <Button variant="ghost" className="h-8 text-xs" onClick={() => navigate('/app/wallet')}>Open wallet →</Button>
            </div>
            <WalletCard
                isSyncing={isSyncing}
                addresses={addresses}
                satsBalance={Number(satsBalance)}
                price={price}
                currency={currency}
                onSend={async (method, asset, amount, recipient) => {
                    if (!wallet) return
                    await send(wallet, asset, amount, recipient, method)
                }}
                payments={walletHistory}
                wallet={wallet!}
                walletHistoryLoading={walletHistoryLoading}
            />
        </div>
    )
}
