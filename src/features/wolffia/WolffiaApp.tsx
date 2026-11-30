import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '@/features/auth/contexts/AuthContext';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { MachineProvider, useMachine } from '@/contexts/MachineContext';
import { authService } from '@/features/auth/services/authService';
import { getActiveDeviceIdValue, setActiveDeviceIdValue } from '@/hooks/useActiveDeviceId';
import { AuthScreens, authScenes, type AuthScene } from './AuthScreens';
import { DashboardScreens, type FarmData } from './DashboardScreens';
import { pageLabels, type Page } from './model';
import { toast } from 'sonner';
import './wolffia.css';
import './layout.css';
import './dark.generated.css';
import './dark.css';
import { I18nProvider, useI18n } from '@/i18n/I18nProvider';
const overlays = {
  session: 'เซสชันหมดอายุ',
  'confirm-dose': 'ยืนยันเติมสารละลาย',
  'confirm-logout': 'ยืนยันออกจากระบบ',
};
const previewScenes = { ...authScenes, ...pageLabels, ...overlays };
function currentRoute() {
  const value = location.hash.replace(/^#\/?/, '');
  return value in previewScenes ? value : '';
}
export default function WolffiaApp() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" storageKey="vite-ui-theme">
      <I18nProvider>
        <AuthProvider>
          <WolffiaRouter />
        </AuthProvider>
        <Toaster />
      </I18nProvider>
    </ThemeProvider>
  );
}
function WolffiaRouter() {
  const { t } = useI18n();
  const { user, isLoading, logout } = useAuth();
  const preview = new URLSearchParams(location.search).get('preview') === '1';
  const [resetToken, setResetToken] = useState(
    () =>
      new URLSearchParams(location.hash.slice(1)).get('reset_token') ||
      new URLSearchParams(location.search).get('token') ||
      '',
  );
  const [route, setRoute] = useState(() =>
    resetToken ? 'reset' : currentRoute() || (location.hash === '#forgot-password' ? 'forgot' : 'login'),
  );
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!resetToken) return;
    const url = new URL(location.href);
    url.searchParams.delete('token');
    url.hash = 'reset';
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, [resetToken]);
  useEffect(() => {
    if (!user || preview) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setExpired(true), 30 * 60 * 1000);
    };
    reset();
    const events = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach(e => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach(e => window.removeEventListener(e, reset));
    };
  }, [user?.id, preview]);
  const [demoPump, setDemoPump] = useState(true);
  const [demoDosing, setDemoDosing] = useState(false);
  const navigate = (next: string) => {
    history.pushState(null, '', `${location.pathname}${location.search}#${next}`);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  useEffect(() => {
    const update = () => {
      const token =
        new URLSearchParams(location.hash.slice(1)).get('reset_token') ||
        new URLSearchParams(location.search).get('token');
      if (token) {
        setResetToken(token);
        setRoute('reset');
      } else setRoute(currentRoute() || 'login');
    };
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
    };
  }, []);
  useEffect(() => {
    if (!isLoading && user && !preview && route === 'login') navigate('overview');
  }, [isLoading, user, preview]);
  useEffect(() => {
    let active = true;
    if (!user || preview) {
      setReady(true);
      return;
    }
    setReady(false);
    authService
      .getMyDevices()
      .then(devices => {
        if (!active) return;
        const current = getActiveDeviceIdValue();
        if (!devices.some(d => d.device_id === current)) {
          const device = devices.find(d => d.is_primary) || devices[0];
          setActiveDeviceIdValue(device?.device_id || '');
        }
      })
      .catch(() => {
        /* The devices page provides retry and pairing without hiding the dashboard. */
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [user?.id, preview]);
  const leave = () => {
    setExpired(false);
    if (!preview) logout();
    navigate('login');
  };
  const isAuth = route in authScenes;
  const page = (route in pageLabels ? route : 'overview') as Page;
  const modal =
    expired || route === 'session'
      ? 'session'
      : route === 'confirm-dose'
        ? 'dose'
        : route === 'confirm-logout'
          ? 'logout'
          : undefined;
  const demo: FarmData = {
    connected: true,
    updated: t('{time} น.', { time: '14:00' }),
    temperature: 27.4,
    ec: 1.18,
    ph: 6.6,
    pump: demoPump,
    dosing: demoDosing,
    locked: false,
    history: [],
    togglePump: i => (i === 0 ? setDemoPump(v => !v) : setDemoDosing(v => !v)),
    dose: () => {
      setDemoDosing(true);
      toast.success(t('สั่งเติมสารละลายแล้ว'), { description: t('โหมดพรีวิว'), duration: 2000 });
    },
  };
  if (isLoading || (!preview && user && !ready))
    return (
      <div className="wolffia wf-network" role="status">
        {t('กำลังเตรียมข้อมูลฟาร์ม…')}
      </div>
    );
  return (
    <>
      {isAuth || (!preview && !user) ? (
        <AuthScreens
          scene={(isAuth ? route : 'login') as AuthScene}
          navigate={navigate}
          preview={preview}
          enter={() => navigate('overview')}
          resetToken={resetToken}
        />
      ) : preview ? (
        <DashboardScreens
          page={page}
          navigate={navigate}
          preview
          data={demo}
          logout={leave}
          initialModal={modal}
        />
      ) : (
        <MachineProvider>
          <LiveDashboard page={page} navigate={navigate} logout={leave} modal={modal} />
        </MachineProvider>
      )}
      {preview && (
        <div className="wf-preview-tools">
          <span>Figma</span>
          <select aria-label={t('เลือกหน้าพรีวิว')} value={route} onChange={e => navigate(e.target.value)}>
            {Object.entries(previewScenes).map(([key, label]) => (
              <option key={key} value={key}>
                {t(label)}
              </option>
            ))}
          </select>
          <button onClick={() => navigate('overview')}>{t('แดชบอร์ด')}</button>
        </div>
      )}
    </>
  );
}
const NO_HISTORY: FarmData['history'] = [];
function LiveDashboard({
  page,
  navigate,
  logout,
  modal,
}: {
  page: Page;
  navigate: (p: Page) => void;
  logout: () => void;
  modal?: 'session' | 'dose' | 'logout';
}) {
  const { t, locale } = useI18n();
  const machine = useMachine();
  // Readings and charts show only while the board is sending (a reading in the last 10 s).
  // Offline, they go blank; the history is kept, so the chart resumes from it on reconnect.
  const live = machine.boardConnected;
  const data: FarmData = {
    connected: machine.boardConnected,
    updated: machine.lastTelemetryAt
      ? t('{time} น.', {
          time: new Date(machine.lastTelemetryAt).toLocaleTimeString(locale, {
            timeZone: 'Asia/Bangkok',
            hour: '2-digit',
            minute: '2-digit',
          }),
        })
      : '—',
    // A cabinet with an unplugged DS18B20 sends temp_c null; show "—", not 0 °C.
    temperature: live && machine.cabinet?.tempValid !== false ? machine.tempValue : null,
    ec: live ? machine.ecValue : null,
    ph: live ? machine.phValue : null,
    pump: live && machine.pump1On,
    dosing: live && machine.pump2On,
    locked: machine.locked || machine.emergencyStopActive,
    history: live ? machine.telemetryHistory : NO_HISTORY,
    cabinet: machine.cabinet,
    togglePump: machine.togglePump,
    dose: machine.sendStartCommand,
  };
  return (
    <DashboardScreens
      page={page}
      navigate={navigate}
      preview={false}
      data={data}
      logout={logout}
      initialModal={modal}
    />
  );
}
