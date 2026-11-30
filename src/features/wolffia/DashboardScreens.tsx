import { MonthPicker } from './MonthPicker';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { MotionGauge } from './MotionGauge';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { MinimalDatePicker } from '@/components/ui/minimal-date-picker';
import { MinimalTimePicker } from '@/components/ui/minimal-time-picker';
import { authService, type AdminDbDeviceRow } from '@/features/auth/services/authService';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { CabinetStatus } from '@/contexts/MachineContext';
import { CabinetPanel } from './CabinetPanel';
import { getActiveDeviceIdValue, setActiveDeviceIdValue, useActiveDeviceId } from '@/hooks/useActiveDeviceId';
import { createMyCropYieldEntry, loadMyCropYieldEntries, type CropYieldEntry } from '@/utils/cropYieldStore';
import { downloadSimplePdf } from '@/utils/download';
import {
  Action,
  Asset,
  Brand,
  Field,
  Heading,
  Notice,
  Panel,
  Pill,
  Preferences,
  Toggle,
  type AssetSet,
} from './ui';
import { bangkokNow, formatValue, pageLabels, readSaved, sensors, type Page, type SensorKey } from './model';
import { useI18n } from '@/i18n/I18nProvider';
export type FarmData = {
  connected: boolean;
  updated: string;
  temperature: number | null;
  ec: number | null;
  ph: number | null;
  pump: boolean;
  dosing: boolean;
  locked: boolean;
  history: { timestamp: string; deviceId: string; tempValue: number; ecValue: number; phValue: number }[];
  /** Live pump-cabinet status; when present the control panel mirrors the cabinet read-only. */
  cabinet?: CabinetStatus | null;
  togglePump: (index: number) => void;
  dose: () => void;
};
/** The cabinet reports this probe out of water (its reading is sent as 0). The DS18B20
 * reads air and water alike, so temperature is never reported dry. */
function probeOutOfWater(data: FarmData, key: SensorKey) {
  if (!data.connected || !data.cabinet) return false;
  if (key === 'ph') return !data.cabinet.phInWater;
  if (key === 'ec') return !data.cabinet.ecInWater;
  return false;
}
/** Most points the trend chart draws; longer histories are averaged into time slots. */
const MAX_PLOT_POINTS = 360;
function TrendDot({
  cx,
  cy,
  index,
  color,
  ripple = true,
}: {
  cx?: number;
  cy?: number;
  index?: number;
  color: string;
  ripple?: boolean;
}) {
  if (cx === undefined || cy === undefined) return null;
  return (
    <g className="wf-trend-dot" style={{ color }}>
      {/* The pulsing ring is a design-preview flourish; on live data it reads as flicker. */}
      {ripple && (
        <circle
          className="wf-dot-ripple"
          cx={cx}
          cy={cy}
          r={6}
          style={{ animationDelay: `${(index || 0) * 0.18}s` }}
        />
      )}
      <circle className="wf-dot-core" cx={cx} cy={cy} r={3.5} fill="white" stroke={color} strokeWidth={2} />
    </g>
  );
}
const keys: SensorKey[] = ['temperature', 'ec', 'ph'];
const backgrounds: Partial<Record<Page, [AssetSet, string]>> = {
  overview: ['11:3', 'img01Overview'],
  temperature: ['14:48', 'img02Temperature'],
  ec: ['14:253', 'img03Ec'],
  ph: ['14:458', 'img04PH'],
  devices: ['15:184', 'img05Devices'],
  profile: ['21:628', 'imgP1'],
  notifications: ['21:869', 'imgP2'],
  reports: ['22:786', 'imgP3'],
};
export function DashboardScreens({
  page,
  navigate,
  preview,
  data,
  logout,
  initialModal,
}: {
  page: Page;
  navigate: (p: Page) => void;
  preview: boolean;
  data: FarmData;
  logout: () => void;
  initialModal?: 'session' | 'dose' | 'logout';
}) {
  const { t } = useI18n();
  const [modal, setModal] = useState<'session' | 'dose' | 'logout' | null>(initialModal || null);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('Auto');
  const cabinet = preview ? null : (data.cabinet ?? null);
  // Readings only show while the board sends, so a stale dry-probe flag must not either.
  const probeDry = !preview && keys.some(k => probeOutOfWater(data, k));
  useEffect(() => setModal(initialModal || null), [initialModal]);
  const bg = backgrounds[page] || backgrounds.overview!;
  const status = preview ? t('ESP32 ออนไลน์') : data.connected ? t('ESP32 ออนไลน์') : t('ESP32 ออฟไลน์');
  const links: Page[] = ['overview', 'temperature', 'ec', 'ph', 'devices', 'reports'];
  const searchResults = Object.entries(pageLabels).filter(
    ([p, label]) => p !== 'network' && t(label).toLowerCase().includes(search.toLowerCase()),
  );
  if (page === 'network')
    return (
      <main className="wolffia wf-network">
        <span className="wf-success-icon danger">
          <Asset set="20:685" name="imgIcon" />
        </span>
        <h1>{t('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')}</h1>
        <p>
          {t('ไม่สามารถดึงข้อมูลจากระบบได้ในขณะนี้ อาจเกิดจากอินเทอร์เน็ตขัดข้อง')}
          <br />
          {t('หรือเซิร์ฟเวอร์กำลังปรับปรุง กรุณาลองอีกครั้ง')}
        </p>
        <Pill tone="neutral">ERR_NETWORK · 503</Pill>
        <div className="wf-two-col">
          <Action onClick={() => navigate('overview')}>{t('ลองอีกครั้ง')}</Action>
          <Action variant="outline" onClick={() => navigate('devices')}>
            {t('ตรวจสอบสถานะระบบ')}
          </Action>
        </div>
        <Panel>
          <b>{t('ลองตรวจสอบสิ่งเหล่านี้')}</b>
          <p>{t('• เชื่อมต่อ Wi-Fi หรืออินเทอร์เน็ตอยู่หรือไม่')}</p>
          <p>{t('• ESP32 ที่ฟาร์มยังเปิดอยู่และมีไฟสถานะ')}</p>
          <p>{t('• หากยังไม่ได้ ให้ติดต่อผู้ดูแลระบบ')}</p>
        </Panel>
      </main>
    );
  return (
    <main className="wolffia wf-dashboard" data-screen={page}>
      <div className="wf-dashboard-backdrop" aria-hidden="true">
        <Asset set={bg[0]} name={bg[1]} className="wf-cover" />
      </div>
      <header className="wf-nav">
        <Brand onClick={() => navigate('overview')} />
        <nav aria-label={t('เมนูหลัก')}>
          {links.map(p => (
            <button
              key={p}
              type="button"
              className={page === p ? 'active' : ''}
              aria-current={page === p ? 'page' : undefined}
              onClick={() => navigate(p)}
            >
              {t(pageLabels[p])}
            </button>
          ))}
        </nav>
        <div className="wf-nav-actions">
          <div className="wf-search">
            <Asset name="imgFrame1" />
            <input
              aria-label={t('ค้นหาหน้า')}
              placeholder={t('ค้นหา…')}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && (
              <div className="wf-search-results">
                {searchResults.length ? (
                  searchResults.map(([p, label]) => (
                    <button
                      key={p}
                      onClick={() => {
                        navigate(p as Page);
                        setSearch('');
                      }}
                    >
                      {t(label)}
                    </button>
                  ))
                ) : (
                  <small>{t('ไม่พบหน้าที่ค้นหา')}</small>
                )}
              </div>
            )}
          </div>
          <Preferences />
          <button
            className={`wf-nav-icon ${page === 'notifications' ? 'selected' : ''}`}
            aria-label={t('การแจ้งเตือน')}
            onClick={() => navigate('notifications')}
          >
            <Asset name="imgBell" />
          </button>
          <button
            className="wf-nav-icon avatar"
            aria-label={t('โปรไฟล์ของฉัน')}
            onClick={() => navigate('profile')}
          >
            <Asset name="imgFrame2" />
          </button>
        </div>
      </header>
      {preview && <span className="wf-demo-label">{t('โหมดพรีวิว · ข้อมูลตัวอย่าง')}</span>}
      {page === 'overview' && (
        <>
          <div className="wf-page-heading">
            <div>
              <h1>{t('ระบบเพาะเลี้ยงไข่ผำอัจฉริยะ')}</h1>
              <p>{t('ภาพรวมฟาร์ม ตรวจวัดคุณภาพน้ำ และติดตามการทำงานของ ESP32 ในหน้าจอเดียว')}</p>
            </div>
            <div className="wf-status">
              <Pill tone={data.connected ? 'good' : 'neutral'}>
                <Wifi size={14} className="wf-wifi-icon" />
                {status}
              </Pill>
              <small>
                {t('อัปเดตล่าสุด')} {data.updated}
              </small>
            </div>
          </div>
          <div className="wf-overview-grid">
            <Panel className="wf-camera">
              <Heading
                title={t('กล้องถังเพาะเลี้ยง')}
                description={preview ? t('ถัง A • ภาพสด') : t('ถัง A • ภาพตัวอย่างจากการออกแบบ')}
                icon="imgIcon"
                right={preview ? <Pill tone="live">LIVE</Pill> : <Pill tone="neutral">{t('ตัวอย่าง')}</Pill>}
              />
              <div className="wf-camera-feed">
                <Asset name="imgFeed" alt={t('ถังเพาะเลี้ยงไข่ผำ')} />
                <span>{preview ? '14:00:12 • 1080p' : t('ยังไม่ได้ตั้งค่ากล้องสด')}</span>
              </div>
            </Panel>
            <Panel className="wf-readings">
              <Heading
                title={t('ค่าจากเซนเซอร์')}
                description={t('อ่านค่าแบบเรียลไทม์ • อัปเดต {updated}', { updated: data.updated })}
                icon="imgIcon1"
                right={
                  <Pill tone={data.connected && !probeDry ? 'good' : 'neutral'}>
                    {probeDry
                      ? t('หัววัดไม่ได้อยู่ในน้ำ')
                      : data.connected
                        ? t('ทั้ง 3 ตัวปกติ')
                        : t('ออฟไลน์')}
                  </Pill>
                }
              />
              {keys.map(key => {
                const s = sensors[key];
                const value = data[key];
                const zeroedDry = !preview && probeOutOfWater(data, key);
                return (
                  <button
                    key={key}
                    className={`wf-sensor-tile ${key}`}
                    onClick={() => navigate(key)}
                    style={{ '--sensor-color': s.color } as CSSProperties}
                  >
                    <div className="wf-mini-gauge">
                      <MotionGauge sensorKey={key} value={value} />
                      <span>
                        <Asset name={s.icon} />
                      </span>
                    </div>
                    <div className="wf-sensor-info">
                      <div className="wf-between">
                        <div>
                          <b>{t(s.label)}</b>
                          <small>{s.sensor}</small>
                        </div>
                        <Pill
                          tone={
                            value === null || zeroedDry
                              ? 'neutral'
                              : value >= s.min && value <= s.max
                                ? 'good'
                                : 'warn'
                          }
                        >
                          {zeroedDry
                            ? t('ไม่ได้จุ่มน้ำ')
                            : value === null
                              ? t(!preview && !data.connected ? 'ออฟไลน์' : 'รอข้อมูล')
                              : value >= s.min && value <= s.max
                                ? t('ปกติ')
                                : t('ต้องระวัง')}
                        </Pill>
                      </div>
                      <div className="wf-value">
                        {formatValue(key, value)} <small>{s.unit}</small>
                      </div>
                      <div className="wf-range-bar">
                        <i />
                        <span
                          style={{
                            left: `${Math.max(0, Math.min(100, (((value ?? s.value) - s.domain[0]) / (s.domain[1] - s.domain[0])) * 100))}%`,
                          }}
                        >
                          <Asset name={s.marker} />
                        </span>
                      </div>
                      <div className="wf-between wf-range-caption">
                        <small>
                          {t('ช่วงเหมาะสม')} {s.min.toFixed(1)}–{s.max.toFixed(1)} {s.unit}
                        </small>
                        <small>{s.domain.join(' – ')}</small>
                      </div>
                    </div>
                  </button>
                );
              })}
            </Panel>
            <Panel className="wf-control">
              <Heading
                title={t('ระบบควบคุม')}
                description={
                  cabinet ? t('ตู้ควบคุม ESP32 • ดูสถานะอย่างเดียว') : t('ESP32 • ถังเพาะเลี้ยง A')
                }
                icon="imgIcon5"
                right={
                  cabinet && !data.connected ? (
                    <Pill tone="neutral">{t('ออฟไลน์')}</Pill>
                  ) : cabinet?.fault ? (
                    <Pill tone="live">FAULT</Pill>
                  ) : (
                    <Pill tone="lime">{cabinet ? cabinet.mode : mode.toUpperCase()}</Pill>
                  )
                }
              />
              <div className="wf-rack">
                <Asset name="imgRack" alt={t('ชั้นเพาะเลี้ยงพร้อมระบบควบคุม ESP32')} />
              </div>
              {cabinet ? (
                <CabinetPanel cabinet={cabinet} connected={data.connected} />
              ) : (
                <>
                  <div className="wf-mode-tabs">
                    {['Manual', 'Auto'].map(m => (
                      <button
                        key={m}
                        className={mode === m ? 'active' : ''}
                        onClick={() => {
                          if (!preview) {
                            toast.info(t('โหมดอัตโนมัติควบคุมจากเฟิร์มแวร์ ESP32'));
                            return;
                          }
                          setMode(m);
                        }}
                        aria-pressed={mode === m}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="wf-control-device">
                    <span className="wf-icon-chip">
                      <Asset name="imgIcon6" />
                    </span>
                    <div>
                      <b>{t('ปั๊มน้ำหมุนเวียน')}</b>
                      <small>{data.pump ? t('กำลังทำงาน') : t('ปิดอยู่')}</small>
                    </div>
                    <Toggle
                      label={t('ปั๊มน้ำหมุนเวียน')}
                      checked={data.pump}
                      disabled={!preview && (!data.connected || data.locked)}
                      onChange={() => data.togglePump(0)}
                    />
                  </div>
                  <div className="wf-control-device">
                    <span className="wf-icon-chip">
                      <Asset name="imgIcon7" />
                    </span>
                    <div>
                      <b>{t('ระบบเติมสารละลาย')}</b>
                      <small>{data.dosing ? t('กำลังทำงาน') : t('พร้อม • รอคำสั่ง')}</small>
                    </div>
                    <Toggle
                      label={t('ระบบเติมสารละลาย')}
                      checked={data.dosing}
                      disabled={!preview && (!data.connected || data.locked)}
                      onChange={() => (data.dosing ? data.togglePump(1) : setModal('dose'))}
                    />
                  </div>
                  <div className="wf-water-level">
                    <div className="wf-between">
                      <span>{t('ระดับน้ำในถัง')}</span>
                      <b>{preview ? '88%' : '—'}</b>
                    </div>
                    <div>
                      <i style={{ width: preview ? '88%' : '0%' }} />
                    </div>
                  </div>
                  <Action
                    variant="lime"
                    className="wf-full"
                    disabled={!preview && (!data.connected || data.locked)}
                    onClick={() => setModal('dose')}
                  >
                    <Asset name="imgIcon8" />
                    {t('สั่งเติมสารละลายทันที')}
                  </Action>
                </>
              )}
            </Panel>
          </div>
        </>
      )}
      {keys.includes(page as SensorKey) && (
        <SensorScreen
          key={page}
          sensorKey={page as SensorKey}
          data={data}
          preview={preview}
          navigate={navigate}
        />
      )}
      {page === 'devices' && <DevicesScreen preview={preview} data={data} />}
      {page === 'profile' && <ProfileScreen preview={preview} onLogout={() => setModal('logout')} />}
      {page === 'notifications' && <NotificationsScreen preview={preview} data={data} navigate={navigate} />}
      {page === 'reports' && <ReportsScreen preview={preview} data={data} />}
      <Dialog open={!!modal} onOpenChange={open => !open && setModal(null)}>
        <DialogContent className="wolffia wf-modal">
          <span className={`wf-success-icon ${modal === 'logout' ? 'danger' : ''}`}>
            {modal === 'session' ? (
              <Clock3 />
            ) : modal === 'dose' ? (
              <Asset set="71:1660" name="imgIcon" />
            ) : (
              <Asset set="71:1679" name="imgIcon" />
            )}
          </span>
          <DialogTitle>
            {modal === 'session'
              ? t('เซสชันหมดอายุ')
              : modal === 'dose'
                ? t('ยืนยันเติมสารละลาย')
                : t('ยืนยันออกจากระบบ')}
          </DialogTitle>
          <DialogDescription>
            {modal === 'session'
              ? t('เพื่อความปลอดภัยของฟาร์ม กรุณาเข้าสู่ระบบอีกครั้ง')
              : modal === 'dose'
                ? t('ระบบจะส่งคำสั่งเติมสารละลายไปยัง ESP32 ต้องการดำเนินการต่อหรือไม่?')
                : t('ต้องการออกจากระบบ WolffiaSmart หรือไม่?')}
          </DialogDescription>
          <div className="wf-two-col">
            <Action variant="outline" onClick={() => (modal === 'session' ? logout() : setModal(null))}>
              {modal === 'session' ? t('ออกจากระบบ') : t('ยกเลิก')}
            </Action>
            <Action
              variant={modal === 'logout' ? 'danger' : 'primary'}
              onClick={() => {
                if (modal === 'dose') {
                  data.dose();
                  setModal(null);
                } else logout();
              }}
            >
              {modal === 'session'
                ? t('เข้าสู่ระบบอีกครั้ง')
                : modal === 'dose'
                  ? t('ยืนยันเติมสารละลาย')
                  : t('ออกจากระบบ')}
            </Action>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
function SensorScreen({
  sensorKey,
  data,
  preview,
  navigate,
}: {
  sensorKey: SensorKey;
  data: FarmData;
  preview: boolean;
  navigate: (p: Page) => void;
}) {
  const { t, locale } = useI18n();
  const s = sensors[sensorKey];
  const set = s.set as AssetSet;
  const value = data[sensorKey];
  // Only a reading the board zeroed for dry probes is labelled "not in water".
  const probeDry = !preview && probeOutOfWater(data, sensorKey);
  const { user } = useAuth();
  const deviceId = useActiveDeviceId();
  const storageKey = `wolffia-thresholds:${preview ? 'preview' : `${user?.id}:${deviceId}`}:${sensorKey}`;
  const [saved, setSaved] = useState(() =>
    readSaved(storageKey, { min: s.min as number, max: s.max as number, enabled: true }),
  );
  const [low, setLow] = useState(String(saved.min));
  const [high, setHigh] = useState(String(saved.max));
  const [enabled, setEnabled] = useState(saved.enabled);
  const [range, setRange] = useState(1);
  const [error, setError] = useState('');
  useEffect(() => {
    const next = readSaved(storageKey, { min: s.min as number, max: s.max as number, enabled: true });
    setSaved(next);
    setLow(String(next.min));
    setHigh(String(next.max));
    setEnabled(next.enabled);
    setError('');
  }, [storageKey, s.min, s.max]);
  const field = sensorKey === 'temperature' ? 'tempValue' : sensorKey === 'ec' ? 'ecValue' : 'phValue';
  // Readings for this device inside the selected range, oldest first. Allow a minute of
  // clock difference so a browser clock behind the server does not hide the newest reading.
  const readings = useMemo(() => {
    if (preview) return [];
    const now = Date.now();
    return data.history
      .filter(r => {
        const age = now - Date.parse(r.timestamp);
        // Paired IDs may be typed in lower case; the board reports upper case.
        return (
          r.deviceId.toUpperCase() === deviceId.toUpperCase() && age >= -60000 && age <= range * 86400000
        );
      })
      .map(r => ({ ms: Date.parse(r.timestamp), value: r[field] }))
      .sort((a, b) => a.ms - b.ms);
  }, [preview, range, data.history, deviceId, field]);
  const plot = useMemo(() => {
    if (preview)
      return Array.from({ length: range === 1 ? 7 : range }, (_, i) => ({
        time: range === 1 ? `${String(6 + i * 3).padStart(2, '0')}:00` : t('{day} ต.ค.', { day: i + 1 }),
        value: s.series[i % s.series.length],
      }));
    const label = (ms: number) =>
      new Date(ms).toLocaleString(locale, {
        timeZone: 'Asia/Bangkok',
        day: range > 1 ? 'numeric' : undefined,
        month: range > 1 ? 'short' : undefined,
        hour: '2-digit',
        minute: '2-digit',
      });
    if (readings.length <= MAX_PLOT_POINTS) return readings.map(r => ({ time: label(r.ms), value: r.value }));
    // Thousands of SVG points make every update slow and jumpy. Average into fixed time
    // slots (anchored to the epoch, so earlier slots never shift); a new reading only
    // updates or adds the newest slot.
    const slotMs = (range * 86400000) / MAX_PLOT_POINTS;
    const slots = new Map<number, { ms: number; sum: number; count: number }>();
    for (const r of readings) {
      const key = Math.floor(r.ms / slotMs);
      const slot = slots.get(key);
      if (slot) {
        slot.sum += r.value;
        slot.count += 1;
        slot.ms = r.ms;
      } else slots.set(key, { ms: r.ms, sum: r.value, count: 1 });
    }
    return Array.from(slots.values(), slot => ({ time: label(slot.ms), value: slot.sum / slot.count }));
  }, [preview, range, readings, s.series, t, locale]);
  const stats = preview
    ? [s.low, s.avg, s.high]
    : readings.length
      ? [
          readings.reduce((m, r) => Math.min(m, r.value), Infinity),
          readings.reduce((a, r) => a + r.value, 0) / readings.length,
          readings.reduce((m, r) => Math.max(m, r.value), -Infinity),
        ]
      : [null, null, null];
  return (
    <>
      <div className="wf-breadcrumb">
        <button onClick={() => navigate('overview')}>{t('ภาพรวม')}</button> / <b>{t(s.nav)}</b>
      </div>
      <div className="wf-page-heading">
        <div>
          <h1>{t(s.title)}</h1>
          <p>{t(s.description)}</p>
        </div>
        <div className="wf-range-tabs">
          {[1, 7, 30].map(n => (
            <button key={n} className={range === n ? 'active' : ''} onClick={() => setRange(n)}>
              {n === 1 ? t('24 ชม.') : t('{n} วัน', { n })}
            </button>
          ))}
        </div>
      </div>
      <div className="wf-sensor-layout">
        <Panel className="wf-current">
          <Heading
            title={t('ค่าปัจจุบัน')}
            description={t('อัปเดต {updated}', { updated: data.updated })}
            icon="imgIcon"
            set={set}
            right={
              <Pill
                tone={
                  value === null || probeDry
                    ? 'neutral'
                    : value >= saved.min && value <= saved.max
                      ? 'good'
                      : 'warn'
                }
              >
                {probeDry
                  ? t('ไม่ได้จุ่มน้ำ')
                  : value === null
                    ? t(!preview && !data.connected ? 'ออฟไลน์' : 'รอข้อมูล')
                    : value >= saved.min && value <= saved.max
                      ? t('ปกติ')
                      : t('ต้องระวัง')}
              </Pill>
            }
          />
          <div className="wf-large-gauge" title={`${t(s.label)}: ${formatValue(sensorKey, value)} ${s.unit}`}>
            <MotionGauge sensorKey={sensorKey} value={value} thresholds={[saved.min, saved.max]} />
            <div>
              <b>{formatValue(sensorKey, value)}</b>
              <small>{s.unit}</small>
            </div>
            <span>{s.domain[0]}</span>
            <span>{s.domain[1]}</span>
          </div>
          <div className="wf-stat-grid">
            {['ต่ำสุด', 'เฉลี่ย', 'สูงสุด'].map((l, i) => (
              <div key={l}>
                <small>{t(l)}</small>
                <b>
                  {formatValue(sensorKey, stats[i])} {sensorKey !== 'ph' && s.unit}
                </b>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="wf-trend">
          <Heading
            title={t('แนวโน้ม{name}', { name: sensorKey === 'temperature' ? 'อุณหภูมิ' : `ค่า ${s.nav}` })}
            description={`${range === 1 ? t('24 ชั่วโมงล่าสุด • ทุก 3 ชั่วโมง') : t('{range} วันล่าสุด', { range })}`}
            icon="imgIcon"
            set={set}
            right={
              !preview && !data.connected ? (
                <Pill tone="neutral">{t('ออฟไลน์')}</Pill>
              ) : (
                <small style={{ color: s.color }}>{t('━ ค่าที่วัดได้　▪ ช่วงเหมาะสม')}</small>
              )
            }
          />
          <div className="wf-trend-chart">
            {plot.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={plot} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
                  <defs>
                    <linearGradient id={`area-${sensorKey}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity={0.2} />
                      <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e2e8dc" />
                  <XAxis
                    dataKey="time"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#75806f', fontSize: 11 }}
                    minTickGap={20}
                  />
                  <YAxis
                    domain={[s.domain[0], s.domain[1]]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#75806f', fontSize: 11 }}
                  />
                  <ReferenceArea y1={saved.min} y2={saved.max} fill={s.color} fillOpacity={0.06} />
                  <Tooltip
                    contentStyle={{ background: '#13230f', border: 0, borderRadius: 12, color: '#fff' }}
                    formatter={(v: number) => [`${formatValue(sensorKey, v)} ${s.unit}`, t(s.nav)]}
                  />
                  <Area
                    type="linear"
                    dataKey="value"
                    stroke={s.color}
                    strokeWidth={2.5}
                    fill={`url(#area-${sensorKey})`}
                    isAnimationActive={false}
                    dot={plot.length < 50 ? <TrendDot color={s.color} ripple={preview} /> : false}
                    activeDot={{
                      r: 7,
                      stroke: 'white',
                      strokeWidth: 3,
                      fill: s.color,
                      className: 'wf-dot-active',
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="wf-empty">
                {!preview && !data.connected
                  ? t('บอร์ดไม่ได้เชื่อมต่อ • กราฟจะแสดงเมื่อบอร์ดส่งข้อมูล')
                  : t('ยังไม่มีข้อมูลเซนเซอร์ในช่วงเวลานี้')}
              </div>
            )}
          </div>
        </Panel>
        <Panel className="wf-sensor-device">
          <Heading
            title={t('เซนเซอร์ที่ใช้งาน')}
            icon="imgIcon1"
            set={set}
            right={
              <Pill tone={data.connected ? 'good' : 'neutral'}>
                {data.connected ? t('เชื่อมต่อแล้ว') : t('ออฟไลน์')}
              </Pill>
            }
          />
          <div className="wf-device-body">
            <Asset set={set} name="imgPhoto" alt={t('เซนเซอร์ {sensor}', { sensor: s.sensor })} />
            <div>
              <h3>{s.sensor}</h3>
              <p>
                {sensorKey === 'temperature'
                  ? t('เซนเซอร์วัดอุณหภูมิแบบกันน้ำ')
                  : sensorKey === 'ec'
                    ? t('Conductivity probe พร้อมบอร์ดแปลงสัญญาณ')
                    : t('Analog pH sensor พร้อมหัววัดแบบแก้ว')}
              </p>
              <span>
                {t('โปรโตคอล')} <b>{sensorKey === 'temperature' ? '1-Wire' : 'Analog'}</b>
              </span>
              <span>
                {sensorKey === 'temperature' ? t('ความแม่นยำ') : t('ช่วงวัด')}{' '}
                <b>
                  {sensorKey === 'temperature'
                    ? '±0.5 °C'
                    : sensorKey === 'ph'
                      ? 'pH 0–14'
                      : t('ชดเชยอุณหภูมิ')}
                </b>
              </span>
              <span>
                {t('สอบเทียบล่าสุด')} <b>{preview ? t('12 ต.ค. 2569') : '—'}</b>
              </span>
            </div>
          </div>
        </Panel>
        <Panel className="wf-water-quality">
          <Heading
            title={t('สถานะคุณภาพน้ำ')}
            description={preview ? t('ข้อมูลตัวอย่างสำหรับต้นแบบ') : t('ข้อมูลจากเซนเซอร์ของคุณ')}
            icon={sensorKey === 'ec' ? 'imgIcon3' : 'imgIcon2'}
            set={set}
          />
          <div className="wf-stat-grid">
            <div>
              <small>{t('ค่าปัจจุบัน')}</small>
              <b>
                {formatValue(sensorKey, value)} {s.unit}
              </b>
            </div>
            <div>
              <small>{t('บันทึกล่าสุด')}</small>
              <b>{data.updated}</b>
            </div>
            <div>
              <small>{t('การเชื่อมต่อ')}</small>
              <b>{data.connected ? t('ESP32 ออนไลน์') : t('ออฟไลน์')}</b>
            </div>
          </div>
          <Notice>
            {probeDry
              ? t('หัววัดไม่ได้จุ่มน้ำ ค่าจึงแสดงเป็น 0 จนกว่าจะจุ่มหัววัดลงน้ำ')
              : value === null
                ? t(
                    !data.connected
                      ? 'บอร์ดไม่ได้เชื่อมต่อ • ค่าจะแสดงเมื่อบอร์ดส่งข้อมูล'
                      : 'กำลังรอข้อมูลจาก ESP32',
                  )
                : value >= saved.min && value <= saved.max
                  ? t(s.insight)
                  : t('ค่าอยู่นอกช่วงที่ตั้งไว้ กรุณาตรวจสอบคุณภาพน้ำ')}
          </Notice>
        </Panel>
        <Panel className="wf-thresholds">
          <Heading
            title={t('เกณฑ์แจ้งเตือน')}
            description={t('แจ้งเตือนเมื่อค่าออกนอกช่วง')}
            icon={sensorKey === 'ec' ? 'imgIcon5' : 'imgIcon4'}
            set={set}
          />
          <form
            onSubmit={e => {
              e.preventDefault();
              if (
                !Number.isFinite(+low) ||
                !Number.isFinite(+high) ||
                +low >= +high ||
                +low < s.domain[0] ||
                +high > s.domain[1]
              ) {
                setError(
                  t('กรุณาระบุค่าต่ำสุดน้อยกว่าค่าสูงสุด ในช่วง {range}', { range: s.domain.join('–') }),
                );
                return;
              }
              const v = { min: +low, max: +high, enabled };
              localStorage.setItem(storageKey, JSON.stringify(v));
              setSaved(v);
              setError('');
              toast.success(t('บันทึกการตั้งค่าแล้ว'), {
                description: t('เกณฑ์แจ้งเตือนบนเว็บเบราว์เซอร์นี้'),
                duration: 2000,
              });
            }}
          >
            <div className="wf-two-col">
              <Field
                label={t('ต่ำสุด')}
                type="number"
                step="0.1"
                value={low}
                onChange={e => setLow(e.target.value)}
                required
              />
              <Field
                label={t('สูงสุด')}
                type="number"
                step="0.1"
                value={high}
                onChange={e => setHigh(e.target.value)}
                required
              />
            </div>
            <div className="wf-between">
              <b>{t('แจ้งเตือนผ่านแอป')}</b>
              <Toggle label={t('แจ้งเตือนผ่านแอป')} checked={enabled} onChange={setEnabled} />
            </div>
            {error && (
              <small className="wf-error" role="alert">
                {error}
              </small>
            )}
            <Action type="submit" className="wf-full">
              {t('บันทึกการตั้งค่า')}
            </Action>
          </form>
        </Panel>
      </div>
    </>
  );
}
const previewDevices = [
  {
    name: 'ESP32',
    sub: 'DevKit V1',
    role: 'ตัวควบคุมหลัก',
    protocol: 'Wi-Fi',
    state: 'ออนไลน์',
    value: '—',
    image: 'imgThumb',
  },
  {
    name: 'DS18B20',
    sub: 'Temperature',
    role: 'วัดอุณหภูมิน้ำ',
    protocol: '1-Wire',
    state: 'เชื่อมต่อแล้ว',
    value: '27.4 °C',
    image: 'imgThumb1',
  },
  {
    name: 'NA521',
    sub: 'pH sensor',
    role: 'วัดค่า pH',
    protocol: 'Analog',
    state: 'เชื่อมต่อแล้ว',
    value: '6.60',
    image: 'imgThumb2',
  },
  {
    name: 'EC sensor',
    sub: 'Conductivity',
    role: 'วัดค่าการนำไฟฟ้า',
    protocol: 'Analog',
    state: 'เชื่อมต่อแล้ว',
    value: '1.18 mS/cm',
    image: 'imgThumb3',
  },
  {
    name: 'Camera',
    sub: 'Tank camera',
    role: 'ภาพถังเพาะเลี้ยง',
    protocol: 'Wi-Fi',
    state: 'ออนไลน์',
    value: '1080p',
    image: 'imgThumb4',
  },
  {
    name: 'ปั๊มน้ำ',
    sub: 'Water pump',
    role: 'หมุนเวียนน้ำ',
    protocol: 'Relay',
    state: 'ทำงาน',
    value: 'เปิดอยู่',
    image: 'imgThumb',
  },
  {
    name: 'ระบบเติมสารละลาย',
    sub: 'Dosing',
    role: 'ควบคุมสารละลาย',
    protocol: 'Relay',
    state: 'พร้อมทำงาน',
    value: 'รอคำสั่ง',
    image: 'imgThumb',
  },
];
function DevicesScreen({ preview, data }: { preview: boolean; data: FarmData }) {
  const { t } = useI18n();
  const [selectedRow, setSelectedRow] = useState<string | null>(null);
  const [devices, setDevices] = useState<AdminDbDeviceRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pairing, setPairing] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const refresh = async (silent = false) => {
    setBusy(true);
    setError('');
    try {
      if (!preview) setDevices(await authService.getMyDevices());
      else if (!silent) toast.success(t('อัปเดตสถานะแล้ว'), { duration: 2000 });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('โหลดอุปกรณ์ไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void refresh(true);
  }, [preview]);
  const activeDeviceId = useActiveDeviceId();
  // The pairing table's status says "paired", not whether the board is sending. The
  // active device is online when its telemetry is fresh, like the dashboard badge.
  const isOnline = (d: AdminDbDeviceRow) =>
    d.status === 'online' ||
    (data.connected && String(d.device_id || '').toUpperCase() === activeDeviceId.toUpperCase());
  const rows = preview
    ? previewDevices
    : devices.map(d => ({
        name: d.device_name || d.device_id || 'ESP32',
        sub: d.device_id || '',
        role: d.location || 'ตัวควบคุมหลัก',
        protocol: 'Wi-Fi',
        state: isOnline(d) ? 'ออนไลน์' : 'ออฟไลน์',
        value: d.is_primary ? 'อุปกรณ์หลัก' : '—',
        image: 'imgThumb',
      }));
  const online = preview ? 7 : devices.filter(isOnline).length;
  return (
    <>
      <div className="wf-page-heading">
        <div>
          <h1>{t('รายการอุปกรณ์')}</h1>
          <p>{t('ตรวจสอบการเชื่อมต่อและสถานะอุปกรณ์ทั้งหมดในระบบ')}</p>
        </div>
        <div className="wf-inline">
          <Action onClick={() => refresh()} disabled={busy}>
            <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
            {t('รีเฟรชสถานะ')}
          </Action>
          {!preview && (
            <Action variant="outline" onClick={() => setPairing(true)}>
              {t('เพิ่มอุปกรณ์')}
            </Action>
          )}
        </div>
      </div>
      <div className="wf-summary-grid">
        {[
          {
            label: 'อุปกรณ์ทั้งหมด',
            value: rows.length,
            sub: preview ? t('เซนเซอร์ 3 • ตัวควบคุม 1 • อื่นๆ 3') : t('อุปกรณ์ที่ผูกกับบัญชีนี้'),
            icon: 'imgIcon2',
          },
          {
            label: 'ออนไลน์',
            value: `${online} / ${rows.length}`,
            sub: 'การเชื่อมต่อกับระบบ',
            icon: 'imgIcon3',
          },
          {
            label: 'ต้องตรวจสอบ',
            value: rows.length - online,
            sub: online === rows.length ? t('ไม่มีการแจ้งเตือนค้างอยู่') : t('ตรวจสอบการเชื่อมต่อ'),
            icon: 'imgIcon4',
          },
          { label: 'อัปเดตล่าสุด', value: data.updated, sub: 'ESP32 ส่งข้อมูลตามรอบ', icon: 'imgIcon5' },
        ].map(s => (
          <Panel key={s.label} className="wf-summary">
            <span className="wf-icon-chip">
              <Asset set="15:184" name={s.icon} />
            </span>
            <div>
              <small>{t(s.label)}</small>
              <b>{s.value}</b>
              <small>{t(s.sub)}</small>
            </div>
          </Panel>
        ))}
      </div>
      {error && <Notice danger>{error}</Notice>}
      <Panel>
        <div className="wf-table-scroll">
          <table className="wf-table wf-devices-table">
            <thead>
              <tr>
                {['อุปกรณ์', 'หน้าที่', 'การเชื่อมต่อ', 'สถานะ', 'ค่าล่าสุด', 'อัปเดต', ''].map((l, i) => (
                  <th key={i}>{t(l)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((d, i) => (
                <tr
                  key={i}
                  tabIndex={0}
                  data-selected={selectedRow === d.name}
                  onClick={() => setSelectedRow(d.name)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedRow(d.name);
                      setDetail(d.name);
                    }
                  }}
                >
                  <td>
                    <div className="wf-table-device">
                      <Asset set="15:184" name={d.image} alt={d.name} />
                      <span>
                        <b>{t(d.name)}</b>
                        <small>{d.sub}</small>
                      </span>
                    </div>
                  </td>
                  <td>{t(d.role)}</td>
                  <td>{d.protocol}</td>
                  <td>
                    <Pill tone={d.state === 'ออฟไลน์' ? 'neutral' : 'good'}>{t(d.state)}</Pill>
                  </td>
                  <td>
                    <b>{t(d.value)}</b>
                  </td>
                  <td>{data.updated}</td>
                  <td>
                    <button
                      aria-label={t('รายละเอียด {name}', { name: d.name })}
                      className="wf-more"
                      onClick={() => setDetail(d.name)}
                    >
                      •••
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <div className="wf-empty">
              {busy ? t('กำลังโหลดอุปกรณ์…') : t('ยังไม่มีอุปกรณ์ กดเพิ่มอุปกรณ์เพื่อเริ่มต้น')}
            </div>
          )}
        </div>
        <small className="wf-table-footer">
          {t('อัปเดตล่าสุด')} {data.updated} •{' '}
          {preview ? t('ข้อมูลตัวอย่างสำหรับต้นแบบ') : t('อุปกรณ์ของคุณ')}
        </small>
      </Panel>
      <Dialog open={pairing} onOpenChange={setPairing}>
        <DialogContent className="wolffia wf-modal">
          <DialogTitle>{t('เพิ่มอุปกรณ์ ESP32')}</DialogTitle>
          <DialogDescription>{t('กรอกรหัสอุปกรณ์และรหัสจับคู่จากอุปกรณ์ของคุณ')}</DialogDescription>
          <Notice>
            {t('รหัสอุปกรณ์ต้องตรงกับ DEVICE_ID ในโค้ดบอร์ด เช่น GREENCROP01 • รหัสจับคู่ตั้งเองได้')}
          </Notice>
          <form
            className="wf-form-stack"
            onSubmit={async e => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              setBusy(true);
              try {
                const id = String(f.get('device')).trim().toUpperCase();
                await authService.pairDevice({
                  device_id: id,
                  pairing_code: String(f.get('code')),
                  device_name: String(f.get('name')),
                  is_primary: !devices.length,
                });
                if (!devices.length) setActiveDeviceIdValue(id);
                setPairing(false);
                await refresh();
                toast.success(t('จับคู่อุปกรณ์สำเร็จ'));
              } catch (e) {
                toast.error(e instanceof Error ? e.message : t('จับคู่ไม่สำเร็จ'));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label={t('รหัสอุปกรณ์')} name="device" required />
            <Field label={t('รหัสจับคู่')} name="code" required />
            <Field label={t('ชื่ออุปกรณ์')} name="name" />
            <Action type="submit" disabled={busy}>
              {t('จับคู่อุปกรณ์')}
            </Action>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={!!detail} onOpenChange={open => !open && setDetail(null)}>
        <DialogContent className="wolffia wf-modal">
          <DialogTitle>{detail && t(detail)}</DialogTitle>
          <DialogDescription>{t('ข้อมูลการเชื่อมต่ออุปกรณ์')}</DialogDescription>
          <p>{t(rows.find(d => d.name === detail)?.role ?? '')}</p>
          <Pill>{t(rows.find(d => d.name === detail)?.state ?? '')}</Pill>
          {!preview && (
            <Action
              onClick={async () => {
                const d = devices.find(d => (d.device_name || d.device_id) === detail);
                if (!d?.device_id) return;
                try {
                  await authService.setPrimaryDevice(d.device_id);
                  setActiveDeviceIdValue(d.device_id);
                  toast.success(t('เลือกอุปกรณ์หลักแล้ว'));
                  setDetail(null);
                  await refresh();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : t('เลือกอุปกรณ์ไม่สำเร็จ'));
                }
              }}
            >
              {t('ใช้อุปกรณ์นี้เป็นอุปกรณ์หลัก')}
            </Action>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
function ProfileScreen({ preview, onLogout }: { preview: boolean; onLogout: () => void }) {
  const { t } = useI18n();
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name.split(' ')[0] || (preview ? t('สมชาย') : ''));
  const [last, setLast] = useState(user?.name.split(' ').slice(1).join(' ') || (preview ? t('ใจดี') : ''));
  const [email, setEmail] = useState(user?.email || (preview ? 'somchai@farm.co.th' : ''));
  const [phone, setPhone] = useState(() =>
    readSaved(`wolffia-phone:${preview ? 'preview' : user?.id}`, preview ? '08x-xxx-xxxx' : ''),
  );
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState<Awaited<ReturnType<typeof authService.getMyLoginSessions>> | null>(
    null,
  );
  const [showSessions, setShowSessions] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const photoInput = useRef<HTMLInputElement>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (!preview) await updateProfile({ name: `${name} ${last}`.trim(), email, avatar });
      localStorage.setItem(`wolffia-phone:${preview ? 'preview' : user?.id}`, JSON.stringify(phone));
      toast.success(t('บันทึกข้อมูลส่วนตัวแล้ว'), { duration: 2000 });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('บันทึกไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="wf-page-heading">
        <div>
          <h1>{t('โปรไฟล์ของฉัน')}</h1>
          <p>{t('จัดการข้อมูลส่วนตัว ฟาร์ม และการตั้งค่าบัญชี')}</p>
        </div>
      </div>
      <div className="wf-profile-grid">
        <div className="wf-form-stack">
          <Panel className="wf-profile-card">
            <div className="wf-profile-banner" />
            <span className="wf-profile-avatar">
              {avatar ? <img src={avatar} alt={t('รูปโปรไฟล์ของคุณ')} /> : preview ? '' : name.slice(0, 1)}
            </span>
            <h2>{preview ? 'Green Crop' : user?.name}</h2>
            <Pill>{t('เจ้าของฟาร์ม')}</Pill>
            <div className="wf-contact">
              <p>
                <Asset set="21:628" name="imgIcon" />
                {email}
              </p>
              <p>
                <Asset set="21:628" name="imgIcon1" />
                {phone || t('ยังไม่ได้ระบุเบอร์โทรศัพท์')}
              </p>
              <p>
                <Asset set="21:628" name="imgIcon2" />
                {user?.location || t('ฟาร์มไข่ผำบ้านสวน')}
              </p>
            </div>
            <input
              hidden
              ref={photoInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label={t('เลือกรูปโปรไฟล์')}
              onChange={e => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) {
                  toast.error(t('กรุณาเลือกรูปไม่เกิน 2 MB'));
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => setAvatar(String(reader.result));
                reader.readAsDataURL(file);
              }}
            />
            <Action variant="outline" className="wf-full" onClick={() => photoInput.current?.click()}>
              {t('แก้ไขรูปโปรไฟล์')}
            </Action>
          </Panel>
          <Panel>
            <Heading
              title={t('ฟาร์มของฉัน')}
              description={t('สรุปอุปกรณ์ที่ผูกกับบัญชีนี้')}
              icon="imgIcon3"
              set="21:628"
            />
            <div className="wf-stat-grid">
              {[
                ['ถังเพาะเลี้ยง', '2'],
                ['ESP32', '1'],
                ['เซนเซอร์', '3'],
              ].map(([l, v]) => (
                <div key={l}>
                  <b>{preview ? v : '—'}</b>
                  <small>{t(l)}</small>
                </div>
              ))}
            </div>
          </Panel>
        </div>
        <div className="wf-form-stack">
          <Panel>
            <form onSubmit={save} className="wf-form-stack">
              <Heading
                title={t('ข้อมูลส่วนตัว')}
                description={t('ข้อมูลนี้ใช้สำหรับการติดต่อและรายงาน')}
                icon="imgIcon4"
                set="21:628"
                right={
                  <Action type="submit" disabled={busy}>
                    {busy ? t('กำลังบันทึก…') : t('บันทึกการเปลี่ยนแปลง')}
                  </Action>
                }
              />
              <div className="wf-two-col">
                <Field
                  label={t('ชื่อ')}
                  id="wf-profile-name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                />
                <Field label={t('นามสกุล')} value={last} onChange={e => setLast(e.target.value)} />
              </div>
              <div className="wf-two-col">
                <Field
                  label={t('อีเมล')}
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
                <Field
                  label={t('เบอร์โทรศัพท์')}
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                />
              </div>
            </form>
          </Panel>
          <Panel className="wf-security">
            <Heading
              title={t('ความปลอดภัย')}
              description={t('รหัสผ่านและการเข้าสู่ระบบ')}
              icon="imgIcon5"
              set="21:628"
            />
            <button onClick={() => setRecovery(true)}>
              <span>
                <b>{t('เปลี่ยนรหัสผ่าน')}</b>
                <small>{t('ตั้งรหัสผ่านใหม่ผ่านอีเมลที่ยืนยันแล้ว')}</small>
              </span>
              <Asset set="21:628" name="imgIcon6" />
            </button>
            <button
              onClick={async () => {
                setShowSessions(true);
                if (preview) return;
                try {
                  setSessions(await authService.getMyLoginSessions());
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : t('โหลดเซสชันไม่สำเร็จ'));
                }
              }}
            >
              <span>
                <b>{t('อุปกรณ์ที่เข้าสู่ระบบ')}</b>
                <small>{t('ตรวจสอบประวัติการใช้งานบัญชี')}</small>
              </span>
              <Asset set="21:628" name="imgIcon6" />
            </button>
            <Action variant="danger" onClick={onLogout}>
              <Asset set="21:628" name="imgIcon7" />
              {t('ออกจากระบบ')}
            </Action>
          </Panel>
        </div>
      </div>
      <Dialog open={showSessions} onOpenChange={setShowSessions}>
        <DialogContent className="wolffia wf-modal">
          <DialogTitle>{t('อุปกรณ์ที่เข้าสู่ระบบ')}</DialogTitle>
          <DialogDescription>{t('ประวัติการเข้าสู่ระบบล่าสุดของคุณ')}</DialogDescription>
          {preview ? (
            <p>
              Android • Chrome
              <br />
              {t('คอมพิวเตอร์ • Chrome')}
            </p>
          ) : sessions ? (
            sessions.length ? (
              sessions.map((s, i) => (
                <p key={i}>
                  {s.device_name || s.device_type} • {s.browser}
                  <br />
                  <small>
                    {s.login_time} • {s.status}
                  </small>
                </p>
              ))
            ) : (
              <p>{t('ยังไม่มีประวัติ')}</p>
            )
          ) : (
            <p>{t('กำลังโหลด…')}</p>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={recovery} onOpenChange={setRecovery}>
        <DialogContent className="wolffia wf-modal">
          <DialogTitle>{t('เปลี่ยนรหัสผ่าน')}</DialogTitle>
          <DialogDescription>
            {t('ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่')} {email}
          </DialogDescription>
          <Action
            onClick={async () => {
              try {
                if (!preview) await authService.passwordRecovery({ email });
                toast.success(preview ? t('ส่งลิงก์แล้ว (พรีวิว)') : t('หากพบบัญชี ระบบจะส่งลิงก์ทางอีเมล'));
                setRecovery(false);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : t('ส่งลิงก์ไม่สำเร็จ'));
              }
            }}
          >
            {t('ส่งลิงก์ตั้งรหัสผ่าน')}
          </Action>
        </DialogContent>
      </Dialog>
    </>
  );
}
const exampleNotifications = [
  {
    id: 'ph',
    group: 'ค่าน้ำ',
    tone: 'danger',
    icon: 'imgIcon',
    title: 'ค่า pH สูงเกินเกณฑ์',
    body: 'pH 7.40 เกินช่วงที่ตั้งไว้ (6.0–7.0) ถัง A ควรตรวจสอบระบบเติมสารละลาย',
    time: '13:42',
    link: 'ดูกราฟ pH →',
    page: 'ph',
    unread: true,
  },
  {
    id: 'dose',
    group: 'ระบบ',
    tone: 'good',
    icon: 'imgIcon1',
    title: 'เติมสารละลายสำเร็จ',
    body: 'ระบบเติมอัตโนมัติ 120 ml ค่า EC กลับมาอยู่ที่ 1.18 mS/cm',
    time: '13:20',
    unread: true,
  },
  {
    id: 'temp',
    group: 'ค่าน้ำ',
    tone: 'warn',
    icon: 'imgIcon2',
    title: 'อุณหภูมิน้ำเริ่มสูง',
    body: '27.9 °C ใกล้ขอบบนของช่วงเหมาะสม (30 °C)',
    time: '12:10',
    link: 'ดูกราฟอุณหภูมิ →',
    page: 'temperature',
    unread: true,
  },
  {
    id: 'harvest',
    group: 'ระบบ',
    tone: 'neutral',
    icon: 'imgIcon3',
    title: 'อย่าลืมบันทึกผลผลิตวันนี้',
    body: 'บันทึกน้ำหนักไข่ผำที่เก็บเกี่ยว เพื่อใช้ในรายงานรายเดือน',
    time: '09:00',
    link: 'บันทึกผล →',
    page: 'reports',
    unread: false,
  },
  {
    id: 'device',
    group: 'อุปกรณ์',
    tone: 'danger',
    icon: 'imgIcon',
    title: 'ESP32 ขาดการเชื่อมต่อ 4 นาที',
    body: 'กลับมาเชื่อมต่อแล้วเวลา 22:18 น. ไม่มีข้อมูลสูญหาย',
    time: '22:14',
    yesterday: true,
    unread: false,
  },
  {
    id: 'report',
    group: 'อุปกรณ์',
    tone: 'good',
    icon: 'imgIcon1',
    title: 'รายงานเดือนกันยายนพร้อมแล้ว',
    body: 'ผลผลิตรวม 18.6 kg เพิ่มขึ้น 12% จากเดือนก่อน',
    time: '08:00',
    link: 'เปิดรายงาน →',
    page: 'reports',
    yesterday: true,
    unread: false,
  },
];
function NotificationsScreen({
  preview,
  data,
  navigate,
}: {
  preview: boolean;
  data: FarmData;
  navigate: (p: Page) => void;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const key = `wolffia-notifications:${preview ? 'preview' : user?.id}`;
  const [filter, setFilter] = useState('ทั้งหมด');
  const [read, setRead] = useState<string[]>(() => readSaved(`${key}:read`, []));
  const [prefs, setPrefs] = useState<boolean[]>(() => readSaved(`${key}:prefs`, [true, true, true, false]));
  const items = preview
    ? exampleNotifications
    : ([
        !data.connected && {
          id: 'offline',
          group: 'อุปกรณ์',
          tone: 'warn',
          icon: 'imgIcon2',
          title: t('ESP32 ยังไม่เชื่อมต่อ'),
          body: t('ตรวจสอบเครือข่ายและการจ่ายไฟของอุปกรณ์'),
          time: data.updated,
          unread: true,
          page: 'devices',
          link: t('ตรวจสอบอุปกรณ์ →'),
        },
        !preview &&
          keys.some(k => probeOutOfWater(data, k)) && {
            id: 'probe-dry',
            group: 'ค่าน้ำ',
            tone: 'warn',
            icon: 'imgIcon',
            title: t('หัววัดไม่ได้จุ่มน้ำ'),
            body: t('{probes} แสดงเป็น 0 จนกว่าจะจุ่มหัววัดลงน้ำ', {
              probes: keys
                .filter(k => probeOutOfWater(data, k))
                .map(k => t(sensors[k].label))
                .join(', '),
            }),
            time: data.updated,
            unread: true,
            page: 'overview',
            link: t('ดูภาพรวม →'),
          },
        // Zeros from dry probes are not out-of-range water readings.
        ...keys
          .filter(k => !probeOutOfWater(data, k))
          .filter(k => data[k] !== null && (data[k]! < sensors[k].min || data[k]! > sensors[k].max))
          .map(k => ({
            id: k,
            group: 'ค่าน้ำ',
            tone: 'danger',
            icon: 'imgIcon',
            title: t('{label} ออกนอกช่วง', { label: sensors[k].label }),
            body: t('ค่าปัจจุบัน {value} {unit}', { value: formatValue(k, data[k]), unit: sensors[k].unit }),
            time: data.updated,
            unread: true,
            page: k,
            link: t('ดูกราฟ →'),
          })),
      ].filter(Boolean) as typeof exampleNotifications);
  const isUnread = (item: (typeof exampleNotifications)[number]) => item.unread && !read.includes(item.id);
  const shown = items.filter(n =>
    filter === 'ทั้งหมด' || filter === 'ยังไม่อ่าน'
      ? filter === 'ทั้งหมด' || isUnread(n)
      : n.group === filter,
  );
  const markAll = () => {
    const v = items.map(n => n.id);
    setRead(v);
    localStorage.setItem(`${key}:read`, JSON.stringify(v));
    toast.success(t('อ่านการแจ้งเตือนทั้งหมดแล้ว'), { duration: 2000 });
  };
  return (
    <>
      <div className="wf-page-heading">
        <div>
          <h1>{t('การแจ้งเตือน')}</h1>
          <p>{t('เหตุการณ์ล่าสุดจากเซนเซอร์ อุปกรณ์ และระบบ')}</p>
        </div>
        <Action variant="outline" onClick={markAll}>
          {t('ทำเครื่องหมายว่าอ่านแล้วทั้งหมด')}
        </Action>
      </div>
      <div className="wf-notifications-layout">
        <div>
          <div className="wf-filter-tabs">
            {['ทั้งหมด', 'ยังไม่อ่าน', 'ค่าน้ำ', 'อุปกรณ์', 'ระบบ'].map(f => (
              <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
                {t(f)}
                <span>
                  {f === 'ทั้งหมด'
                    ? items.length
                    : f === 'ยังไม่อ่าน'
                      ? items.filter(isUnread).length
                      : items.filter(i => i.group === f).length}
                </span>
              </button>
            ))}
          </div>
          <Panel className="wf-notification-list">
            {[false, true].map(yesterday => {
              const group = shown.filter(n => !!n.yesterday === yesterday);
              return group.length ? (
                <section key={String(yesterday)}>
                  <small>{yesterday ? t('เมื่อวาน') : t('วันนี้')}</small>
                  {group.map(n => (
                    <article key={n.id} className={`wf-notification ${isUnread(n) ? 'unread' : ''}`}>
                      <span className={`wf-icon-chip ${n.tone}`}>
                        <Asset set="21:869" name={n.icon} />
                      </span>
                      <div>
                        <b>{t(n.title)}</b>
                        <p>{t(n.body)}</p>
                        {n.page && (
                          <button
                            className="wf-text-link"
                            onClick={() => {
                              const v = [...new Set([...read, n.id])];
                              setRead(v);
                              localStorage.setItem(`${key}:read`, JSON.stringify(v));
                              navigate(n.page as Page);
                            }}
                          >
                            {n.link && t(n.link)}
                          </button>
                        )}
                      </div>
                      <time>{n.time}</time>
                      {isUnread(n) && <Asset set="21:869" name="imgUnread" />}
                    </article>
                  ))}
                </section>
              ) : null;
            })}
            {!shown.length && (
              <div className="wf-empty">
                {t('ไม่มีการแจ้งเตือน')}
                {filter === 'ยังไม่อ่าน' ? t('ที่ยังไม่อ่าน') : t('ในหมวดนี้')}
              </div>
            )}
          </Panel>
        </div>
        <aside className="wf-form-stack">
          <Panel>
            <Heading title={t('สรุป 7 วันล่าสุด')} icon="imgIcon4" set="21:869" />
            {[
              ['วิกฤต', 'danger'],
              ['ต้องระวัง', 'warn'],
              ['สำเร็จ', 'good'],
              ['ข้อมูลทั่วไป', 'neutral'],
            ].map(([l, tone]) => (
              <div className="wf-summary-row" key={l}>
                <span>
                  <i className={tone} />
                  {t(l)}
                </span>
                <b>
                  {preview
                    ? { danger: 2, warn: 3, good: 5, neutral: 2 }[tone]
                    : items.filter(i => i.tone === tone).length}
                </b>
              </div>
            ))}
          </Panel>
          <Panel>
            <Heading title={t('แจ้งเตือนเมื่อ')} icon="imgIcon5" set="21:869" />
            {[
              'ค่าน้ำออกนอกเกณฑ์',
              'อุปกรณ์ขาดการเชื่อมต่อ',
              'ระบบเติมสารละลายทำงาน',
              'เตือนบันทึกผลผลิตรายวัน',
            ].map((l, i) => (
              <div key={l} className="wf-summary-row">
                <b>{t(l)}</b>
                <Toggle
                  label={t(l)}
                  checked={prefs[i]}
                  onChange={v => {
                    const next = prefs.map((p, j) => (i === j ? v : p));
                    setPrefs(next);
                    localStorage.setItem(`${key}:prefs`, JSON.stringify(next));
                  }}
                />
              </div>
            ))}
          </Panel>
        </aside>
      </div>
    </>
  );
}
function ReportsScreen({ preview, data }: { preview: boolean; data: FarmData }) {
  const { t, lang, locale } = useI18n();
  const now = bangkokNow();
  const [month, setMonth] = useState(preview ? '2026-10' : now.date.slice(0, 7));
  const [date, setDate] = useState(preview ? '2026-10-29' : now.date);
  const [time, setTime] = useState(preview ? '14:00' : now.time);
  const [weight, setWeight] = useState(preview ? '0.85' : '');
  const [tank, setTank] = useState('ถัง A');
  const [note, setNote] = useState(preview ? t('สีเขียวเข้ม ไม่พบตะไคร่') : '');
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<CropYieldEntry[]>([]);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const deviceId = getActiveDeviceIdValue();
  useEffect(() => {
    let active = true;
    if (!preview)
      loadMyCropYieldEntries(deviceId || undefined)
        .then(r => {
          if (active) setRows(r);
        })
        .catch(e => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [preview, deviceId]);
  const examples: CropYieldEntry[] = [0.85, 0.79, 0.81].map((kg, i) => ({
    id: `sample-${i}`,
    deviceId: 'preview',
    date: `2026-10-${29 - i}`,
    time: '14:00',
    yield: kg * 1000,
    ph: [6.6, 6.55, 6.7][i],
    oxygen: 0,
    ec: [1.18, 1.21, 1.16][i],
    temp: [27.4, 26.9, 27.8][i],
    note: '',
    createdAt: '2026-10-29T07:00:00Z',
  }));
  const selectedRows = [...rows, ...(preview ? examples : [])]
    .filter(r => r.date.startsWith(month))
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const avg = (key: 'temp' | 'ec' | 'ph') =>
    selectedRows.length ? selectedRows.reduce((a, r) => a + r[key], 0) / selectedRows.length : null;
  const total = selectedRows.reduce((a, r) => a + r.yield / 1000, 0);
  const monthName = new Date(`${month}-01T12:00:00+07:00`).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  });
  const moveMonth = (dir: number) => {
    const d = new Date(`${month}-01T12:00:00`);
    d.setMonth(d.getMonth() + dir);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!date || !time || !Number.isFinite(+weight) || +weight <= 0) {
      setError(t('กรุณากรอกวันที่ เวลา และน้ำหนักมากกว่า 0'));
      return;
    }
    if (!preview && (!deviceId || data.temperature === null || data.ec === null || data.ph === null)) {
      setError(t('กรุณาเลือกอุปกรณ์และรอข้อมูลเซนเซอร์ก่อนบันทึก'));
      return;
    }
    setBusy(true);
    try {
      const input = {
        deviceId: preview ? 'preview' : deviceId,
        date,
        time,
        yield: +weight * 1000,
        ph: data.ph ?? 0,
        ec: data.ec ?? 0,
        temp: data.temperature ?? 0,
        oxygen: 0,
        note: `${tank}: ${note}`,
      };
      const row = preview
        ? { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
        : await createMyCropYieldEntry(input);
      setRows(r => [row, ...r]);
      setMonth(date.slice(0, 7));
      toast.success(t('บันทึกผลผลิตแล้ว'), { duration: 2000 });
      setWeight('');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('บันทึกไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  };
  const exportPdf = async () => {
    setBusy(true);
    try {
      await downloadSimplePdf(
        `wolffia-${month}.pdf`,
        `WolffiaSmart Harvest Report\nMonth: ${month}\nTotal yield (kg): ${total.toFixed(2)}\n\nDate,Time,Yield (kg),Temperature (C),EC (mS/cm),pH\n${selectedRows.map(r => `${r.date},${r.time},${(r.yield / 1000).toFixed(2)},${r.temp},${r.ec},${r.ph}`).join('\n')}`,
      );
      toast.success(t('ส่งออกรายงานแล้ว'), { duration: 2000 });
    } catch {
      toast.error(t('ส่งออกรายงานไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  };
  const barValues =
    preview && month === '2026-10'
      ? [12.4, 14.1, 15.8, 17.2, 18.6, 21.4 + rows.reduce((a, r) => a + r.yield / 1000, 0)]
      : Array.from({ length: 6 }, (_, i) => {
          const d = new Date(`${month}-01T12:00:00`);
          d.setMonth(d.getMonth() - 5 + i);
          const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          return rows.filter(r => r.date.startsWith(prefix)).reduce((a, r) => a + r.yield / 1000, 0);
        });
  return (
    <>
      <div className="wf-page-heading">
        <div>
          <h1>{t('รายงานและการวิเคราะห์')}</h1>
          <p>{t('บันทึกผลผลิต และดูภาพรวมคุณภาพน้ำรายเดือน')}</p>
        </div>
        <div className="wf-inline">
          <MonthPicker value={month} onChange={setMonth} />
          <Action onClick={exportPdf} disabled={busy}>
            {t('ส่งออกรายงาน PDF')}
          </Action>
        </div>
      </div>
      <div className="wf-summary-grid">
        {[
          {
            label: 'ผลผลิตรวม',
            value:
              preview && month === '2026-10'
                ? (21.4 + rows.reduce((a, r) => a + r.yield / 1000, 0)).toFixed(1)
                : total.toFixed(2),
            unit: 'kg',
            icon: 'imgIcon3',
            sub: preview
              ? t('◆ +15% จาก ก.ย.')
              : t('{length} รายการในเดือนนี้', { length: selectedRows.length }),
          },
          ...keys.map((k, i) => ({
            label: k === 'temperature' ? t('อุณหภูมิเฉลี่ย') : t('{nav} เฉลี่ย', { nav: sensors[k].nav }),
            value:
              preview && month === '2026-10'
                ? ['27.3', '1.19', '6.62'][i]
                : formatValue(k, avg(k === 'temperature' ? 'temp' : k)),
            unit: sensors[k].unit,
            icon: ['imgIcon5', 'imgIcon6', 'imgIcon7'][i],
            sub: preview
              ? t('ในเกณฑ์ {percent}% ของเวลา', { percent: [94, 97, 91][i] })
              : t('เฉลี่ยจากข้อมูลที่บันทึก'),
          })),
        ].map(s => (
          <Panel className="wf-summary" key={s.label}>
            <span className="wf-icon-chip">
              <Asset set="22:786" name={s.icon} />
            </span>
            <div>
              <small>{t(s.label)}</small>
              <b>
                {s.value} <small>{s.unit}</small>
              </b>
              <small>{t(s.sub)}</small>
            </div>
          </Panel>
        ))}
      </div>
      <div className="wf-reports-grid">
        <div className="wf-form-stack">
          <Panel className="wf-monthly">
            <div>
              <Heading
                title={t('ผลผลิตรายเดือน')}
                description={t('น้ำหนักไข่ผำที่เก็บเกี่ยว (kg) • 6 เดือนล่าสุด')}
                icon="imgIcon8"
                set="22:786"
              />
              <div className="wf-bars">
                {barValues.map((v, i) => {
                  const d = new Date(`${month}-01T12:00:00`);
                  d.setMonth(d.getMonth() - 5 + i);
                  return (
                    <div key={i}>
                      <b>{v.toFixed(1)}</b>
                      <i style={{ height: `${Math.max(2, (v / Math.max(1, ...barValues)) * 100)}%` }} />
                      <small>{d.toLocaleDateString(locale, { month: 'short' })}</small>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="wf-compliance">
              <h3>{t('ค่าน้ำอยู่ในเกณฑ์')}</h3>
              <small>{t('สัดส่วนเวลาทั้งเดือน')}</small>
              {keys.map((k, i) => (
                <div key={k}>
                  <div className="wf-between">
                    <b>{t(sensors[k].nav)}</b>
                    <b>{preview ? `${[94, 97, 91][i]}%` : '—'}</b>
                  </div>
                  <div>
                    <i
                      style={{ width: preview ? `${[94, 97, 91][i]}%` : '0%', background: sensors[k].color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel>
            <Heading
              title={t('บันทึกล่าสุด')}
              description={t('ค่าน้ำถูกแนบอัตโนมัติในขณะบันทึก')}
              icon="imgIcon9"
              set="22:786"
              right={
                <button className="wf-text-link" onClick={() => setAll(v => !v)}>
                  {all ? t('ย่อรายการ') : t('ดูทั้งหมด →')}
                </button>
              }
            />
            <div className="wf-table-scroll">
              <table className="wf-table">
                <thead>
                  <tr>
                    {['วันที่', 'ถัง', 'น้ำหนัก', 'ค่าน้ำขณะเก็บ', 'ผู้บันทึก'].map(l => (
                      <th key={l}>{t(l)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {selectedRows.slice(0, all ? undefined : 3).map(r => (
                    <tr key={r.id}>
                      <td>
                        {new Date(`${r.date}T12:00:00+07:00`).toLocaleDateString(locale, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          timeZone: 'Asia/Bangkok',
                        })}
                      </td>
                      <td>{r.note?.startsWith('ถัง B') ? t('ถัง B') : t('ถัง A')}</td>
                      <td>
                        <b>{(r.yield / 1000).toFixed(2)} kg</b>
                      </td>
                      <td>
                        <div className="wf-water-chips">
                          <span>{r.temp.toFixed(1)} °C</span>
                          <span>{r.ec.toFixed(2)}</span>
                          <span>pH {r.ph.toFixed(2)}</span>
                        </div>
                      </td>
                      <td>{preview ? t('สมชาย') : t('ฉัน')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!selectedRows.length && <div className="wf-empty">{t('ยังไม่มีบันทึกในเดือนนี้')}</div>}
            </div>
          </Panel>
        </div>
        <Panel className="wf-record">
          <form className="wf-form-stack" onSubmit={save}>
            <Heading
              title={t('บันทึกผลผลิต')}
              description={t('บันทึกหลังเก็บเกี่ยวในแต่ละวัน')}
              icon="imgIcon10"
              set="22:786"
            />
            <div className="wf-two-col">
              <div className="wf-field">
                <label>{t('วันที่เก็บเกี่ยว')}</label>
                <MinimalDatePicker
                  value={date}
                  onChange={setDate}
                  ariaLabel={t('วันที่เก็บเกี่ยว')}
                  locale={lang === 'en' ? 'EN' : 'TH'}
                />
              </div>
              <div className="wf-field">
                <label>{t('เวลาเก็บเกี่ยว')}</label>
                <MinimalTimePicker
                  value={time}
                  onChange={setTime}
                  ariaLabel={t('เวลาเก็บเกี่ยว')}
                  locale={lang === 'en' ? 'EN' : 'TH'}
                />
              </div>
            </div>
            <div className="wf-two-col">
              <Field
                label={t('น้ำหนักที่เก็บได้ (kg)')}
                type="number"
                min="0.001"
                step="0.001"
                value={weight}
                onChange={e => setWeight(e.target.value)}
                required
              />
              <label className="wf-field">
                {t('ถังเพาะเลี้ยง')}
                <select value={tank} onChange={e => setTank(e.target.value)}>
                  <option value="ถัง A">{t('ถัง A')}</option>
                  <option value="ถัง B">{t('ถัง B')}</option>
                </select>
              </label>
            </div>
            <Field label={t('หมายเหตุ')} value={note} onChange={e => setNote(e.target.value)} />
            <div className="wf-snapshot">
              <small>{t('ค่าน้ำที่แนบอัตโนมัติ ({updated})', { updated: data.updated })}</small>
              <div className="wf-water-chips">
                <span>{formatValue('temperature', data.temperature)} °C</span>
                <span>EC {formatValue('ec', data.ec)}</span>
                <span>pH {formatValue('ph', data.ph)}</span>
              </div>
            </div>
            {error && <Notice danger>{error}</Notice>}
            <Action type="submit" className="wf-full" disabled={busy}>
              {busy ? t('กำลังบันทึก…') : t('บันทึกผลผลิต')}
            </Action>
          </form>
        </Panel>
      </div>
    </>
  );
}
