import { useWallet } from "@/hooks/use-wallet"
import { WalletCard } from "@/components/dashboard/wallet-card"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { send } from "@/lib/utils"
import type { Asset } from "@/components/dashboard/send"
import type { BreezPayment, SparkPayment } from "@bitlasso/sdk"

export const WalletPage = () => {
    const { wallet } = useWallet()
    const currency = localStorage.getItem('BITLASSO_CURRENCY') || 'USD'

    const [satsBalance, setSatsBalance] = useState(0n)
    const [addresses, setAddresses] = useState<{ btc: string, ln: string, spark: string } | null>(null)
    const [price, setPrice] = useState(0)
    const [walletHistory, setWalletHistory] = useState<SparkPayment[]>([])
    const [walletLoading, setWalletLoading] = useState(true)
    const [walletHistoryLoading, setWalletHistoryLoading] = useState(true)
    const [isSyncing, setIsSyncing] = useState(false)

    const listenersAttached = useRef(false)
    const priceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

    useEffect(() => {
        if (!wallet) return
        if (listenersAttached.current) return

        const refreshBalance = async () => {
            const balance = await wallet.getBalance()
            setSatsBalance(balance.balance)
            const payments = await wallet.listPayments()
            setWalletHistory(payments)
        }
        const onPaymentPending = (payment: BreezPayment) => {
            setIsSyncing(true)
            if (payment.paymentType == 'receive') toast.info(`Payment incoming. Waiting for confirmation...`)
        }
        const onPaymentSent = async (payment: BreezPayment) => {
            toast.success(`Sent ${payment.amount} sats`)
            setIsSyncing(true)
            const balance = await wallet.getBalance()
            setSatsBalance(balance.balance)
            setIsSyncing(false)
        }
        const onPaymentReceived = async (payment: BreezPayment) => {
            setIsSyncing(true)
            toast.success(`Received payment of ${Number(payment.amount)} sats`)
            const balance = await wallet.getBalance()
            setSatsBalance(balance.balance)
            setIsSyncing(false)
        }
        const onPaymentFailed = async () => setIsSyncing(false)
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
        })()

        void (async () => {
            const balance = await wallet.getBalance()
            setSatsBalance(balance.balance)
            const payments = await wallet.listPayments()
            setWalletHistory(payments)
            setWalletHistoryLoading(false)
            setWalletLoading(false)
        })()

        const refreshPrice = async () => {
            const prices = await wallet.fetchPrices()
            const p = prices.find(p => p.currency.toUpperCase() == currency.toUpperCase())
            if (p) setPrice(p.value)
        }
        void refreshPrice()
        priceIntervalRef.current = setInterval(refreshPrice, 60_000)
    }, [wallet])

    const handleSend = async (method: 'spark' | 'lightning' | 'bitcoin', asset: Asset, amount: number, recipient: string) => {
        if (!wallet) return
        await send(wallet, asset, amount, recipient, method)
    }

    return (
        <div className="flex flex-col w-full gap-6 md:gap-10">
            <div className="flex flex-col gap-2">
                <p className="font-serif text-2xl md:text-3xl tracking-tight">Wallet</p>
                <p className="text-sm text-muted-foreground">Self-custodial balances and addresses — receipts and job payments settle here.</p>
            </div>
            {walletLoading && <div className="h-64" />}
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
    )
}
