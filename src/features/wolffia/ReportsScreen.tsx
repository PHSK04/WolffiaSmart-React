import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import {
  Bell,
  CalendarDays,
  ChartColumn,
  ChartLine,
  CircleAlert,
  CircleCheck,
  Download,
  Droplet,
  Info,
  Thermometer,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { downloadSimplePdf } from '@/utils/download';
import { useI18n } from '@/i18n/I18nProvider';
import { MonthPicker } from './MonthPicker';
import { Action, Panel, Pill } from './ui';
import { bangkokNow, formatValue, sensors, type SensorKey } from './model';
import {
  DAY,
  HOUR,
  bangkokParts,
  sampleAlerts,
  sampleSeries,
  type AlertKind,
  type SampleAlert,
} from './sampleData';

/** Mock-up: the month's figures and alerts come from repeatable sample data, not the API. */
type Severity = 'critical' | 'warning' | 'ok' | 'info';
type Filter = 'all' | 'sensor' | 'system';

const KEYS: SensorKey[] = ['temperature', 'ec', 'ph'];
const ICONS: Record<SensorKey, LucideIcon> = { temperature: Thermometer, ec: Zap, ph: Droplet };
const NAMES: Record<SensorKey, string> = { temperature: 'อุณหภูมิ', ec: 'EC', ph: 'pH' };
const SEVERITY_ICONS: Record<Severity, LucideIcon> = {
  critical: TriangleAlert,
  warning: CircleAlert,
  ok: CircleCheck,
  info: Info,
};
const ALERTS: Record<AlertKind, { severity: Severity; system: boolean; title: string; pdf: string }> = {
  ph_high: { severity: 'critical', system: false, title: 'ค่า pH สูงเกินเกณฑ์', pdf: 'pH above range' },
  ec_low: { severity: 'warning', system: false, title: 'ค่า EC ต่ำกว่าที่กำหนด', pdf: 'EC below range' },
  recovered: {
    severity: 'ok',
    system: false,
    title: 'ค่าคุณภาพน้ำกลับสู่เกณฑ์',
    pdf: 'Water quality back in range',
  },
  temp_high: {
    severity: 'critical',
    system: false,
    title: 'อุณหภูมิสูงเกินเกณฑ์',
    pdf: 'Temperature above range',
  },
  cycle_start: {
    severity: 'ok',
    system: true,
    title: 'ระบบเริ่มรอบการเพาะเลี้ยง',
    pdf: 'Growing cycle started',
  },
  clean_done: {
    severity: 'info',
    system: true,
    title: 'ระบบล้างทำความสะอาดเสร็จสิ้น',
    pdf: 'System cleaning finished',
  },
};
/**
 * The three daily-average lines share one chart. Temperature uses the visible axis; EC and pH get
 * hidden axes whose ranges stack their lines below it, as in the design. Tooltips show real values.
 */
const AXES: Record<SensorKey, [number, number]> = { temperature: [20, 34], ec: [0.8, 5], ph: [3, 12] };
/** Alerts this recent in the current month show an unread dot. */
const UNREAD_MS = 3 * DAY;

/** First instant of a month (YYYY-MM) in Bangkok time. */
const monthStart = (month: string) => Date.parse(`${month}-01T00:00:00+07:00`);
const nextMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export function ReportsScreen() {
  const { t, locale } = useI18n();
  const today = bangkokNow().date;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<Filter>('all');
  const [focus, setFocus] = useState<SensorKey>('temperature');
  const [busy, setBusy] = useState(false);

  const monthDate = new Date(`${month}-15T12:00:00+07:00`);
  const monthName = monthDate.toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  });
  const monthOnly = monthDate.toLocaleDateString(locale, { month: 'long', timeZone: 'Asia/Bangkok' });

  const report = useMemo(() => {
    const now = Date.now();
    const start = monthStart(month);
    const end = Math.min(monthStart(nextMonth(month)), now);
    const alerts = sampleAlerts(month, today)
      .filter(a => a.ms <= now)
      .sort((a, b) => b.ms - a.ms);
    const days = new Map<string, Partial<Record<SensorKey, number>>>();
    const stats = {} as Record<SensorKey, { avg: number; min: number; max: number } | null>;
    for (const key of KEYS) {
      // Each hourly point averages the hour before it, so the first point is at 01:00.
      const hourly = end > start ? sampleSeries(key, start + HOUR, end, HOUR) : [];
      if (!hourly.length) {
        stats[key] = null;
        continue;
      }
      const byDay = new Map<string, number[]>();
      for (const p of hourly) {
        const day = bangkokParts(p.ms - 1).date;
        byDay.set(day, [...(byDay.get(day) || []), p.value]);
      }
      byDay.forEach((values, day) => {
        days.set(day, { ...days.get(day), [key]: values.reduce((a, v) => a + v, 0) / values.length });
      });
      // Alert readings are part of the month too, so the extremes agree with the alert list.
      const spikeKind: AlertKind = key === 'temperature' ? 'temp_high' : key === 'ec' ? 'ec_low' : 'ph_high';
      const values = [
        ...hourly.map(p => p.value),
        ...alerts.filter(a => a.kind === spikeKind).map(a => a.value),
      ];
      stats[key] = {
        avg: hourly.reduce((a, p) => a + p.value, 0) / hourly.length,
        min: Math.min(...values),
        max: Math.max(...values),
      };
    }
    const daily = Array.from(days.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({
        label: new Date(`${day}T12:00:00+07:00`).toLocaleDateString(locale, {
          day: 'numeric',
          month: 'short',
          timeZone: 'Asia/Bangkok',
        }),
        ...v,
      }));
    return { alerts, stats, daily, now };
  }, [month, today, locale]);

  const { alerts, stats, daily } = report;
  const counts: Record<Filter, number> = {
    all: alerts.length,
    sensor: alerts.filter(a => !ALERTS[a.kind].system).length,
    system: alerts.filter(a => ALERTS[a.kind].system).length,
  };
  const bySeverity = (list: readonly Severity[]) =>
    alerts.filter(a => list.includes(ALERTS[a.kind].severity)).length;
  const shown = alerts.filter(a =>
    filter === 'all' ? true : filter === 'system' ? ALERTS[a.kind].system : !ALERTS[a.kind].system,
  );
  const isThisMonth = month === today.slice(0, 7);

  const alertText = (a: SampleAlert) => {
    const range = (key: SensorKey) => `${sensors[key].min.toFixed(1)} – ${sensors[key].max.toFixed(1)}`;
    if (a.kind === 'ph_high')
      return t('ตรวจพบค่า pH = {value} (เกณฑ์ {range}) กำลังปรับสภาพน้ำและเติมสาร', {
        value: a.value.toFixed(2),
        range: range('ph'),
      });
    if (a.kind === 'ec_low')
      return t('ตรวจพบค่า EC = {value} mS/cm (เกณฑ์ {range}) กำลังเติมปุ๋ย A/B', {
        value: a.value.toFixed(2),
        range: range('ec'),
      });
    if (a.kind === 'temp_high')
      return t('ตรวจพบอุณหภูมิ = {value}°C (เกณฑ์ ≤ {max}°C) กำลังเปิดพัดลมระบายความร้อน', {
        value: a.value.toFixed(1),
        max: sensors.temperature.max,
      });
    if (a.kind === 'recovered')
      return t('ค่า pH = {ph} และ EC = {ec} mS/cm อยู่ในช่วงที่กำหนด', {
        ph: a.value.toFixed(2),
        ec: (a.ec ?? 0).toFixed(2),
      });
    if (a.kind === 'cycle_start') return t('เริ่มกระบวนการเตรียมน้ำและปรับคุณภาพน้ำอัตโนมัติ');
    return t('ล้างระบบ 1 รอบ และพร้อมสำหรับรอบถัดไป');
  };
  const alertTime = (ms: number) =>
    new Date(ms).toLocaleString(locale, {
      timeZone: 'Asia/Bangkok',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  const exportPdf = async () => {
    setBusy(true);
    try {
      // The PDF font covers Latin text only, so the report is in English. Lines starting with
      // "Report," are headings for the PDF helper; the rest are tables.
      const fmt = (v: number) => v.toFixed(2);
      const statRows = KEYS.map(key => {
        const s = stats[key];
        const name = key === 'temperature' ? 'Temperature (C)' : key === 'ec' ? 'EC (mS/cm)' : 'pH';
        return s ? `${name},${fmt(s.avg)},${fmt(s.min)},${fmt(s.max)}` : `${name},-,-,-`;
      });
      const alertRows = [...alerts].reverse().map(a => {
        const { date, time } = bangkokParts(a.ms);
        const reading = ALERTS[a.kind].system ? '' : ` (${fmt(a.value)})`;
        return `${date},${time},${ALERTS[a.kind].severity},${ALERTS[a.kind].pdf}${reading}`;
      });
      await downloadSimplePdf(
        `wolffia-report-${month}.pdf`,
        [
          `Report,WolffiaSmart report for ${month} (sample data)`,
          'Metric,Average,Lowest,Highest',
          ...statRows,
          '',
          `Report,Alerts: ${alerts.length} (${bySeverity(['critical'])} critical / ${bySeverity(['warning'])} warning / ${bySeverity(['ok', 'info'])} status)`,
          'Date,Time,Level,Alert',
          ...alertRows,
        ].join('\n'),
      );
      toast.success(t('ดาวน์โหลดรายงานแล้ว'), { duration: 2000 });
    } catch {
      toast.error(t('ดาวน์โหลดรายงานไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  };

  const heading = (Icon: LucideIcon, title: string, extra?: string) => (
    <div className="wf-report-heading">
      <span className="wf-report-chip">
        <Icon size={20} />
      </span>
      <h3>
        {title} {extra && <span>({extra})</span>}
      </h3>
    </div>
  );

  return (
    <>
      <div className="wf-page-heading">
        <div>
          <h1>{t('รายงานและการวิเคราะห์')}</h1>
          <p>{t('สรุปรายงานการแจ้งเตือน และวิเคราะห์ข้อมูลการเพาะเลี้ยงไข่ผำ')}</p>
        </div>
        <div className="wf-inline">
          <Pill tone="neutral">{t('ข้อมูลจำลอง')}</Pill>
          <MonthPicker variant="select" value={month} onChange={setMonth} label={t('เลือกเดือนรายงาน')} />
          <Action onClick={exportPdf} disabled={busy}>
            <Download size={18} />
            {t('ดาวน์โหลดรายงาน PDF')}
          </Action>
        </div>
      </div>

      <div className="wf-report-top">
        <Panel className="wf-report-alerts">
          <div className="wf-report-alerts-head">
            {heading(Bell, t('รายการแจ้งเตือน'), monthName)}
            <div className="wf-report-filters" role="group" aria-label={t('กรองการแจ้งเตือน')}>
              {(['all', 'sensor', 'system'] as const).map(f => (
                <button
                  key={f}
                  type="button"
                  className={filter === f ? 'active' : ''}
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                >
                  {f === 'all' ? t('ทั้งหมด') : f === 'sensor' ? t('เซนเซอร์') : t('ระบบ')}
                  <b>{counts[f]}</b>
                </button>
              ))}
            </div>
          </div>
          <ul className="wf-report-alert-list">
            {shown.map(a => {
              const meta = ALERTS[a.kind];
              const SeverityIcon = SEVERITY_ICONS[meta.severity];
              const unread =
                isThisMonth &&
                (meta.severity === 'critical' || meta.severity === 'warning') &&
                report.now - a.ms < UNREAD_MS;
              return (
                <li key={a.id} className={meta.severity}>
                  <span className="wf-report-alert-icon">
                    <SeverityIcon size={22} />
                  </span>
                  <div>
                    <b>{t(meta.title)}</b>
                    <small>{alertText(a)}</small>
                  </div>
                  <time dateTime={new Date(a.ms).toISOString()}>{alertTime(a.ms)}</time>
                  {unread && <i className="wf-report-unread" role="img" aria-label={t('ยังไม่ได้อ่าน')} />}
                </li>
              );
            })}
          </ul>
          {!shown.length && <div className="wf-empty">{t('ไม่มีการแจ้งเตือนในเดือนนี้')}</div>}
        </Panel>

        <div className="wf-report-side">
          <Panel className="wf-report-summary">
            {heading(Bell, t('สรุปการแจ้งเตือนเดือน{month}', { month: monthOnly }))}
            <ul>
              {(
                [
                  ['critical', 'ค่าเกินเกณฑ์ (วิกฤต)', ['critical']],
                  ['warning', 'ค่าใกล้เกณฑ์ (เฝ้าระวัง)', ['warning']],
                  ['ok', 'แจ้งสถานะระบบ', ['ok', 'info']],
                ] as const
              ).map(([tone, label, severities]) => (
                <li key={tone} className={tone}>
                  <i />
                  <span>{t(label)}</span>
                  <b>{t('{count} ครั้ง', { count: bySeverity(severities) })}</b>
                </li>
              ))}
            </ul>
            <div className="wf-report-total">
              <span>{t('รวมทั้งหมด')}</span>
              <b>{t('{count} ครั้ง', { count: alerts.length })}</b>
            </div>
          </Panel>
          <Panel className="wf-report-rules">
            {heading(Info, t('เกณฑ์การแจ้งเตือน'))}
            <p>{t('ระบบจะแจ้งเตือนเมื่อค่าตรวจวัดของน้ำมีค่าเกินหรือต่ำกว่าช่วงที่กำหนด')}</p>
            <ul>
              {KEYS.map(key => {
                const SensorIcon = ICONS[key];
                const s = sensors[key];
                return (
                  <li key={key} className={key}>
                    <SensorIcon size={20} />
                    <b>{t(NAMES[key])}</b>
                    <span>
                      {t('ต่ำกว่า {min} หรือสูงกว่า {max} {unit}', {
                        min: key === 'temperature' ? s.min : s.min.toFixed(1),
                        max: key === 'temperature' ? s.max : s.max.toFixed(1),
                        unit: s.unit,
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>

      <Panel className="wf-report-averages">
        {heading(CalendarDays, t('ค่าเฉลี่ยรายเดือน'), monthName)}
        <div>
          {KEYS.map(key => {
            const SensorIcon = ICONS[key];
            const s = sensors[key];
            return (
              <button
                type="button"
                key={key}
                className={`wf-report-average ${key} ${focus === key ? 'active' : ''}`}
                aria-pressed={focus === key}
                onClick={() => setFocus(key)}
              >
                <span>
                  <SensorIcon size={24} />
                </span>
                <div>
                  <small>
                    {key === 'temperature'
                      ? t('อุณหภูมิเฉลี่ยเดือน{month}', { month: monthOnly })
                      : t('ค่า {name} เฉลี่ยเดือน{month}', { name: s.nav, month: monthOnly })}
                  </small>
                  <b>
                    {formatValue(key, stats[key]?.avg ?? null)} <small>{s.unit}</small>
                  </b>
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <div className="wf-report-bottom">
        <Panel className="wf-report-trend">
          <div className="wf-report-trend-head">
            {heading(ChartLine, t('แนวโน้มค่าเฉลี่ยรายวัน'), monthName)}
            <div className="wf-report-legend" role="group" aria-label={t('เลือกเส้นที่เน้น')}>
              {KEYS.map(key => (
                <button
                  type="button"
                  key={key}
                  className={focus === key ? 'active' : ''}
                  aria-pressed={focus === key}
                  onClick={() => setFocus(key)}
                  style={{ color: sensors[key].color }}
                >
                  <i />
                  {key === 'temperature' ? t('อุณหภูมิ (°C)') : key === 'ec' ? 'EC (mS/cm)' : 'pH'}
                </button>
              ))}
            </div>
          </div>
          <div className="wf-report-chart-area">
            {daily.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={daily} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8dc" />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#75806f', fontSize: 11 }}
                    minTickGap={16}
                  />
                  {KEYS.map(key => (
                    <YAxis
                      key={key}
                      yAxisId={key}
                      hide={key !== 'temperature'}
                      domain={AXES[key]}
                      ticks={key === 'temperature' ? [20, 22, 24, 26, 28, 30, 32, 34] : undefined}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#75806f', fontSize: 11 }}
                    />
                  ))}
                  <Tooltip
                    contentStyle={{ background: '#13230f', border: 0, borderRadius: 12, color: '#fff' }}
                    formatter={(v: number, name: string) => {
                      const key = name as SensorKey;
                      return [`${formatValue(key, v)} ${sensors[key].unit}`, t(NAMES[key])];
                    }}
                  />
                  {KEYS.map(key => (
                    <Line
                      key={key}
                      yAxisId={key}
                      dataKey={key}
                      name={key}
                      type="monotone"
                      stroke={sensors[key].color}
                      strokeWidth={focus === key ? 3 : 2}
                      strokeOpacity={focus === key ? 1 : 0.55}
                      dot={{ r: 3, fill: 'white', strokeWidth: 2 }}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="wf-empty">{t('ยังไม่มีข้อมูลในเดือนนี้')}</div>
            )}
          </div>
        </Panel>

        <Panel className="wf-report-stats">
          {heading(ChartColumn, t('สถิติรายเดือน'), monthName)}
          <ul>
            {KEYS.map(key => {
              const SensorIcon = ICONS[key];
              const unit = key === 'ph' ? '' : ` ${sensors[key].unit}`;
              return (
                <li key={key} className={key}>
                  <SensorIcon size={22} />
                  <b>{t(NAMES[key])}</b>
                  <span>
                    <small>{t('ต่ำสุด')}</small>
                    {formatValue(key, stats[key]?.min ?? null)}
                    {unit}
                  </span>
                  <span>
                    <small>{t('สูงสุด')}</small>
                    {formatValue(key, stats[key]?.max ?? null)}
                    {unit}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </>
  );
}
