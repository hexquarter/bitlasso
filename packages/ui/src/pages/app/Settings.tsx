import { useEffect, useState } from "react"
import { usePostHog } from "@posthog/react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { AlertTriangleIcon, BadgeCheck, CheckCircle2, Copy, Eye, KeyRound, SaveAll, Shield, Terminal, Zap } from "lucide-react"
import { useWallet } from "@/hooks/use-wallet"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { getWallet, isPasskeyMode } from "@/lib/passkey"
import { connectViaExtension, encryptPassphrase, isNostrExtensionAvailable, fetchEncryptedPassphrase, fetchSettings, registerSettings, storeEncryptedPassphrase, type NotificationSettings, type UserSettings, RelayConfig } from "@bitlasso/sdk"
import { nip19 } from "nostr-tools"


export const SettingsPage = () => {
    const relayConfig = new RelayConfig({ dev: import.meta.env.DEV })
    const nostrExtension = isNostrExtensionAvailable()

    const { wallet } = useWallet()
    const posthog = usePostHog()
    const [initializing, setInitializing] = useState(true)
    const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({ email: '', npub: '', webhook: '' })
    const [mnemonic, setMnemonic] = useState<string[]>([])
    const [saveNotifLoading, setSaveNotifLoading] = useState(false)
    const [hasSecuredMnemonic, setHashSecureMnemonic] = useState(localStorage.getItem('BITLASSO_SECURED_MNEMONIC') || 'false')
    const [jsSnippet, _setJsSnippet] = useState(`// Automate your receipts — see README for MCP setup
import * as Receipts from '@bitlasso/receipts'

// Sign the receipt with any Nostr key (wallet-derived, extension…)
const draft = Receipts.draftWorkReceipt({
    title: 'Delivered work',
    amountSats: 25000,
    paymentMethod: 'bolt11',
    paymentRef: '<invoice or payment hash>',
    paymentTo: '<your lightning address>',   // makes it payable
    feeBps: 100,                             // optional 1% service fee
    feeTo: '<fee lightning address>',
    agent: true,
})
const signed = await signer.sign(draft)
await Receipts.publishEvent(signed)`)

    const [identity, setIdentity] = useState<{ npub: string; lightningAddress?: string } | null>(null)
    const [nostrBackup, setNostrBackup] = useState<undefined | boolean>(undefined)
    const [nostrBackupLoading, setNostrBackupLoading] = useState(false)

    useEffect(() => {
        if (!wallet) return

        const fetchData = async () => {
            let settings = await fetchSettings(relayConfig, wallet)
            if (settings?.notification) {
                setNotificationSettings(settings.notification)
            }
            if (!settings) {
                settings = { sparkIdentityKey: wallet.identityPubkey } as UserSettings
            }
            if (!settings.sparkIdentityKey) {
                settings.sparkIdentityKey = wallet.identityPubkey
            }
            await registerSettings(relayConfig, wallet, settings)

            setInitializing(false)

            if (nostrExtension) {
                const nostrConnection = await connectViaExtension()
                const encryptedPassphrase = await fetchEncryptedPassphrase(relayConfig, wallet.nostrConnection.pubkey)
                if (!encryptedPassphrase) {
                    setNostrBackup(false)
                }
                else {
                    setNostrBackup(nostrConnection.pubkey !== wallet.nostrConnection.pubkey)
                }
            }
        }

        fetchData()

        void (async () => {
            try {
                const npub = nip19.npubEncode(wallet.nostrConnection.pubkey)
                const lightningAddress = await wallet.getLightningAddress()
                setIdentity({ npub, lightningAddress })
            } catch {
                setIdentity({ npub: nip19.npubEncode(wallet.nostrConnection.pubkey) })
            }
        })()
    }, [wallet])


    const handleSaveNotifSettings = async () => {
        if (!wallet) return
        setSaveNotifLoading(true)

        let settings = await fetchSettings(relayConfig, wallet)
        if (!settings) {
            settings = { notification: notificationSettings } as UserSettings
        }
        else {
            settings.notification = notificationSettings
        }

        await registerSettings(relayConfig, wallet, settings)

        void (() => posthog?.capture('notification_settings_saved', {}))()

        setTimeout(() => {
            setSaveNotifLoading(false)
            toast.success('Your notification settings have been saved')
        }, 1000)
    }

    const handleRevealSecret = async () => {
        if (isPasskeyMode()) {
            try {
                const wallet = await getWallet()
                if (wallet.seed.type == 'mnemonic') {
                    setMnemonic(wallet.seed.mnemonic.split(' '))
                }
            }
            catch (error) {
                console.error('Failed to retrieve passkey wallet', error)
            }
        }

        const _mnemonic = localStorage.getItem('BITLASSO_MNEMONIC') as string
        setMnemonic(_mnemonic.split(' '))
        void (() => posthog?.capture('wallet_secret_revealed'))()
    }

    const copy = async () => {
        await navigator.clipboard.writeText(mnemonic.join(' '))
        const toastId = toast.info('Your passphrase have been copied into the clipboard')
        setTimeout(() => {
            toast.dismiss(toastId)
        }, 2000)
    }

    const confirmSecuredMnemonic = () => {
        localStorage.setItem('BITLASSO_SECURED_MNEMONIC', 'true')
        setHashSecureMnemonic('true')
        setMnemonic([])
    }

    const signNostrConnect = async () => {
        const connection = await connectViaExtension()
        setNotificationSettings((prev: NotificationSettings) => ({ ...prev, npub: connection.npub }))
    }

    const handleSecureWithNostr = async () => {
        try {
            setNostrBackupLoading(true)
            const connection = await connectViaExtension()

            let passphrase: string | null = null

            if (isPasskeyMode()) {
                try {
                    const wallet = await getWallet()
                    if (wallet.seed.type == 'mnemonic') {
                        passphrase = wallet.seed.mnemonic
                    }
                }
                catch (error) {
                    console.error('Failed to retrieve passkey wallet', error)
                    toast.error('Failed to retrieve passkey wallet')
                    setNostrBackupLoading(false)
                    return
                }
            }
            else {
                passphrase = localStorage.getItem('BITLASSO_MNEMONIC')
            }

            if (!passphrase) {
                toast.error('Failed to retrieve mnemonic')
                setNostrBackupLoading(false)
                return
            }

            const encryptedPassphrase = encryptPassphrase(passphrase, connection)
            await storeEncryptedPassphrase(relayConfig, connection, encryptedPassphrase)

            setTimeout(() => {
                setNostrBackupLoading(false)
                setNostrBackup(true)
                confirmSecuredMnemonic()
                const toastId = toast.success('Your passphrase has been secured with your Nostr identity')
                setTimeout(() => {
                    toast.dismiss(toastId)
                }, 2000)
            }, 1000)
        }
        catch (error) {
            setNostrBackupLoading(false)
            console.error('Failed to secure passphrase with nostr', error)
            toast.error('Failed to secure your passphrase with Nostr')
        }
    }

    return (
        <div className="flex flex-1 flex-col h-full w-full">
            <div className="flex flex-col gap-6 md:gap-10 w-full">
                <div className="flex flex-col gap-2">
                    <h1 className="text-3xl md:text-4xl font-serif font-normal text-foreground">Settings</h1>
                    <h2 className="text-sm md:text-base font-light text-muted-foreground">Your identity, your keys, your automation.</h2>
                </div>

                <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
                    {/* Identity */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-3 text-sm">
                                <span className="bg-primary/10 p-2.5 rounded-full items-center"><BadgeCheck className="h-4 w-4 text-primary" /></span>
                                <span className="font-mono uppercase tracking-wider text-gray-500">Identity</span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-3">
                            {initializing && <>
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                            </>}
                            {!initializing && identity && <>
                                <div className="flex flex-col gap-1.5">
                                    <Label className="text-xs text-muted-foreground">Your npub (receipts are signed with this)</Label>
                                    <button
                                        className="text-left font-mono text-xs bg-muted/40 border border-border/40 rounded-md px-3 py-2.5 break-all hover:border-border transition-colors"
                                        onClick={() => { navigator.clipboard.writeText(identity.npub); toast.success('npub copied') }}
                                    >
                                        {identity.npub}
                                    </button>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label className="text-xs text-muted-foreground">Your lightning address (embedded in receipts — makes them payable)</Label>
                                    <button
                                        className="text-left font-mono text-xs bg-muted/40 border border-border/40 rounded-md px-3 py-2.5 break-all hover:border-border transition-colors flex items-center justify-between gap-2"
                                        onClick={() => { if (identity.lightningAddress) { navigator.clipboard.writeText(identity.lightningAddress); toast.success('Lightning address copied') } }}
                                    >
                                        <span className="break-all">{identity.lightningAddress ?? 'not available'}</span>
                                        {identity.lightningAddress && <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                                    </button>
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    Clients pay this address to settle your receipts — the money goes straight to your wallet, never through us.
                                </p>
                            </>}
                        </CardContent>
                    </Card>

                    {/* Wallet & security */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-3 text-sm">
                                <span className="bg-primary/10 p-2.5 rounded-full items-center"><KeyRound className="h-4 w-4 text-primary" /></span>
                                <span className="font-mono uppercase tracking-wider text-gray-500">Wallet & security</span>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            {hasSecuredMnemonic != 'true' && <Alert className="bg-primary/10 border-1 border-primary/20">
                                <AlertTriangleIcon />
                                <AlertTitle>Secure your wallet</AlertTitle>
                                <AlertDescription className="flex flex-col gap-2">
                                    <p className="text-sm">Your wallet is protected by a secret phrase that only you have access to.</p>
                                    <p className="text-sm text-primary font-semibold">No account recovery, no reset link, no support ticket can get it back if lost.</p>
                                </AlertDescription>
                            </Alert>
                            }
                            {!initializing && nostrBackup === true &&
                                <p className="text-sm flex items-center gap-2 text-green-800 bg-green-100/50 border border-green-200 p-2.5 rounded-md">
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />Your passphrase is backed up with your Nostr identity.
                                </p>}
                            {!initializing && nostrExtension && nostrBackup === false &&
                                <div className="flex flex-col gap-3">
                                    <p className="text-sm text-muted-foreground">Backup your passphrase with your Nostr identity to avoid losing it.</p>
                                    <Button className="text-sm gap-2 px-4 w-full" onClick={() => handleSecureWithNostr()}>
                                        {nostrBackupLoading ? <Spinner /> : <span className="flex items-center gap-2"><Shield />Secure your passphrase with Nostr</span>}
                                    </Button>
                                </div>
                            }
                            {mnemonic.length == 0 && <Button variant="outline" className={`w-full text-sm gap-2 px-4`} onClick={handleRevealSecret}>
                                <Eye />
                                <p>Reveal passphrase for export</p>
                            </Button>}
                            {mnemonic.length > 0 &&
                                <div className="flex flex-col gap-4">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                                        {mnemonic.map((word, index) => (
                                            <div className='border border-input items-center flex justify-center rounded-sm text-muted-foreground font-medium text-sm h-10' key={index}>{word}</div>
                                        ))}
                                    </div>
                                    <div className='flex text-sm text-gray-600 gap-2 justify-end' onClick={() => copy()}>
                                        <Copy className="w-5" />
                                    </div>
                                    {hasSecuredMnemonic == 'false' && <Button className="text-sm" onClick={confirmSecuredMnemonic}>Secured!</Button>}
                                </div>
                            }
                        </CardContent>
                    </Card>

                    {/* Notifications */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-3 text-sm">
                                <span className="bg-primary/10 p-2.5 rounded-full items-center"><Zap className="h-4 w-4 text-primary" /></span>
                                <span className="font-mono uppercase tracking-wider text-gray-500">Notifications</span>
                            </CardTitle>
                            <CardDescription>Get updates when receipts are confirmed or payments arrive.</CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            {initializing && <>
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                                <Skeleton className="h-10 w-full" />
                            </>}
                            {!initializing && <>
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor='email' className="text-sm">Email</Label>
                                    <Input
                                        id='email'
                                        className="text-sm"
                                        value={notificationSettings.email}
                                        placeholder="you@example.com"
                                        onChange={(e) => setNotificationSettings({ ...notificationSettings, email: e.target.value })} />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor='npub' className="text-sm">Nostr npub</Label>
                                    <Input
                                        id='npub'
                                        className="text-sm font-mono"
                                        value={notificationSettings.npub}
                                        placeholder="npub1…"
                                        onChange={(e) => setNotificationSettings({ ...notificationSettings, npub: e.target.value })} />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor='webhook' className="text-sm">Webhook URL</Label>
                                    <Input
                                        id='webhook'
                                        className="text-sm font-mono"
                                        value={notificationSettings.webhook}
                                        placeholder="https://…"
                                        onChange={(e) => setNotificationSettings({ ...notificationSettings, webhook: e.target.value })} />
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2 justify-between">
                                    {nostrExtension && !notificationSettings.npub && <Button
                                        className="text-sm flex-1 gap-2 px-4"
                                        variant='outline'
                                        onClick={signNostrConnect} >
                                        <Zap />
                                        <p>Fill with Nostr extension</p>
                                    </Button>}
                                    <Button
                                        className={`text-sm gap-2 px-4 sm:w-auto w-full`}
                                        variant='default'
                                        onClick={handleSaveNotifSettings} disabled={saveNotifLoading}>
                                        <SaveAll />
                                        <p>Save {saveNotifLoading && <Spinner />}</p>
                                    </Button>
                                </div>
                            </>}
                        </CardContent>
                    </Card>

                    {/* Automation / API */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-3 text-sm">
                                <span className="bg-primary/10 p-2.5 rounded-full items-center"><Terminal className="h-4 w-4 text-primary" /></span>
                                <span className="font-mono uppercase tracking-wider text-gray-500">Automation</span>
                            </CardTitle>
                            <CardDescription>
                                Issue receipts from code or connect your agents via{' '}
                                <a href="https://github.com/hexquarter/bitlasso" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">MCP</a>.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            {initializing && <Skeleton className="h-50 w-full" />}
                            {!initializing &&
                                <div className="relative group">
                                    <pre className="p-3 rounded-md bg-zinc-950 text-zinc-300 text-[10px] sm:text-[11px] overflow-x-auto font-mono border border-zinc-800">
                                        {jsSnippet}
                                    </pre>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="absolute border text-white top-2 right-2 h-6 w-6 p-4"
                                        onClick={() => {
                                            navigator.clipboard.writeText(jsSnippet)
                                            toast.success('Snippet copied')
                                        }}
                                    >
                                        <Copy className="h-3 w-3" />
                                    </Button>
                                </div>
                            }
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div >
    )
}
