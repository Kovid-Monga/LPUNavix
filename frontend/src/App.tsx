import { useEffect } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import { CampusAppProvider, useCampusApp } from '@/context/CampusAppContext';
import { AdminBlocksProvider } from '@/context/AdminBlocksContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { MobileHeader } from '@/components/layout/MobileHeader';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Topbar } from '@/components/layout/Topbar';
import { WeatherWidget } from '@/components/layout/WeatherWidget';
import { FeatureBar } from '@/components/layout/FeatureBar';
import { CampusMapView } from '@/components/map/CampusMapView';
import { CampusLayersCard } from '@/components/map/CampusLayersCard';
import { FloatingMapControls } from '@/components/map/FloatingMapControls';
import { DirectionsPanel } from '@/components/panels/DirectionsPanel';
import { KartsPanel } from '@/components/panels/KartsPanel';
import { LocationDetailsSlide } from '@/components/panels/LocationDetailsSlide';
import { AlertsPanel } from '@/components/panels/AlertsPanel';
import { SettingsPanel } from '@/components/panels/SettingsPanel';
import { SearchFilterPanel } from '@/components/panels/SearchFilterPanel';
import { RouteTopbar } from '@/components/navigation/RouteTopbar';
import { RoutePreviewSheet } from '@/components/navigation/RoutePreviewSheet';
import { ActiveNavBar } from '@/components/navigation/ActiveNavBar';
import { AssistantPanel } from '@/components/assistant/AssistantPanel';
import { AdminLoginModal } from '@/components/admin/AdminLoginModal';
import { AdminPanelModal } from '@/components/admin/AdminPanelModal';
import { BlockConfirmModal } from '@/components/admin/BlockConfirmModal';
import { ShareModal } from '@/components/common/ShareModal';
import { Toast } from '@/components/common/Toast';

function AppShell() {
  const { routePreviewOpen, activeNavRunning, activeRoute } = useCampusApp();
  const isRoutePreviewActive = Boolean(routePreviewOpen && activeRoute);
  const isNavActive = Boolean(activeNavRunning && activeRoute);

  useEffect(() => {
    document.body.classList.toggle('gmaps-route-active', isRoutePreviewActive);
    document.body.classList.toggle('navigation-active', isNavActive);
    return () => {
      document.body.classList.remove('gmaps-route-active', 'navigation-active');
    };
  }, [isRoutePreviewActive, isNavActive]);

  return (
    <>
      <div
        id="app-container"
        className={`${isRoutePreviewActive ? 'route-preview-active' : ''} ${isNavActive ? 'active-navigation-mode' : ''}`.trim()}
      >
        <Sidebar />

        <main id="main-viewport">
          <MobileHeader />
          <Topbar />
          <WeatherWidget />
          <CampusMapView />
          <CampusLayersCard />
          <FloatingMapControls />

          <DirectionsPanel />
          <KartsPanel />
          <LocationDetailsSlide />
          <AlertsPanel />
          <SettingsPanel />
          <SearchFilterPanel />

          <ActiveNavBar />
          <MobileBottomNav />
          <FeatureBar />
        </main>
      </div>

      <RouteTopbar />
      <RoutePreviewSheet />
      <ShareModal />
      <AdminLoginModal />
      <AdminPanelModal />
      <BlockConfirmModal />
      <AssistantPanel />
      <Toast />
    </>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <CampusAppProvider>
        <AdminBlocksProvider>
          <AppShell />
        </AdminBlocksProvider>
      </CampusAppProvider>
    </ThemeProvider>
  );
}

export default App;
