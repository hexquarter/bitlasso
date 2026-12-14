import { HashRouter, Route, Routes, useLocation } from "react-router"
import { HomePage } from "./pages/landing/HomePage"
import { AppRoot } from "./AppRoot"
import { WalletProvider } from "./hooks/use-wallet"
import { SettingsProvider } from "./hooks/use-settings"
import { Toaster } from "sonner"
import { useEffect, useRef } from "react"
import { TermsPage } from "./pages/landing/TermsPage"
import { PrivacyPage } from "./pages/landing/PrivacyPage"
import { DeveloperPage } from "./pages/landing/DeveloperPage"
import { ReputationPage } from "./pages/landing/ReputationPage"
import { JobsPage } from "./pages/landing/JobsPage"

function ScrollToAnchor() {
    const location = useLocation();
    const lastHash = useRef('');

    // listen to location change using useEffect with location as dependency
    // https://jasonwatmore.com/react-router-v6-listen-to-location-route-change-without-history-listen
    useEffect(() => {
        if (location.hash) {
            lastHash.current = location.hash.slice(1); // safe hash for further use after navigation
        }

        if (lastHash.current && document.getElementById(lastHash.current)) {
            setTimeout(() => {
                document
                    .getElementById(lastHash.current)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start', });
                lastHash.current = '';
            }, 100);
        }
    }, [location]);

    return null;
}

export const Root = () => {
    return (
        <HashRouter>
            <Routes>
                <Route path='/' Component={HomePage} />
                <Route path='/developers' Component={DeveloperPage} />
                <Route path='/reputation' Component={ReputationPage} />
                <Route path='/jobs' Component={JobsPage} />
                <Route path='/terms' Component={TermsPage} />
                <Route path='/privacy' Component={PrivacyPage} />
                <Route path='/app/*' element={
                    <WalletProvider>
                        <SettingsProvider>
                            <AppRoot />
                        </SettingsProvider>
                    </WalletProvider>
                } />
            </Routes>
            <Toaster />
            <ScrollToAnchor />
        </HashRouter>
    )
}