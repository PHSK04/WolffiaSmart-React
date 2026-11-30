/**
 * Time windows and repeatable sample data for the mock-up screens (sensor trends, harvest, reports).
 * The same inputs always give the same values, so charts do not jump between renders.
 */
import type { SensorKey } from './model';

export const HOUR = 3600000;
export const DAY = 24 * HOUR;
export type Preset = '24h' | '7d' | '30d';
export const PRESET_SPANS: Record<Preset, number> = { '24h': DAY, '7d': 7 * DAY, '30d': 30 * DAY };
export const MAX_CUSTOM_SPAN = 90 * DAY;

/** Plot step for a window: hourly up to 2 days, every 6 hours up to 14 days, then daily. */
export const stepFor = (span: number) => (span <= 2 * DAY ? HOUR : span <= 14 * DAY ? 6 * HOUR : DAY);

/** YYYY-MM-DD and HH:mm in Bangkok time. */
export function bangkokParts(ms: number) {
  const [date, time] = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(ms))
    .split(' ');
  return { date, time };
}
export const parseBangkok = (date: string, time: string) => Date.parse(`${date}T${time || '00:00'}:00+07:00`);

const SENSOR_SEEDS: Record<SensorKey, number> = { temperature: 0, ec: 1, ph: 2 };

/** One sample reading: a daily cycle, a slow drift and light noise around the sensor's usual level. */
function sampleReading(key: SensorKey, ms: number) {
  const hours = ms / HOUR + 7;
  const hour = ((hours % 24) + 24) % 24;
  const day = hours / 24;
  const daily = (peakHour: number) => Math.cos((2 * Math.PI * (hour - peakHour)) / 24);
  const drift = (period: number) => Math.sin((2 * Math.PI * day) / period);
  const seed = Math.sin(Math.floor(hours) * 12.9898 + SENSOR_SEEDS[key] * 78.233) * 43758.5453;
  const noise = (seed - Math.floor(seed)) * 2 - 1;
  // Hot afternoons on some days pass 30 °C, so reports show a few out-of-range readings.
  if (key === 'temperature') return 27.6 + 1.7 * daily(15) + 0.8 * drift(9) + 0.25 * noise;
  if (key === 'ec') return 1.19 - 0.03 * daily(15) + 0.05 * drift(5) + 0.015 * noise;
  return 6.62 + 0.12 * daily(14) + 0.08 * drift(7) + 0.04 * noise;
}

/** One averaged sample point per step, so daily points do not all land on the same hour. */
export function sampleSeries(key: SensorKey, from: number, to: number, step = stepFor(to - from)) {
  const samples = Math.round(step / HOUR);
  const out: { ms: number; value: number }[] = [];
  for (let ms = Math.ceil(from / step) * step; ms <= to; ms += step) {
    let sum = 0;
    for (let i = 0; i < samples; i++) sum += sampleReading(key, ms - i * HOUR);
    out.push({ ms, value: sum / samples });
  }
  return out;
}

/** `photo` is an image URL: a bundled sample photo or an object URL of the user's upload. */
export type Harvest = { id: string; date: string; kg: number; note: string; photo?: string };
const HARVEST_DAYS = [5, 12, 19, 26];
/** The current month repeats the harvest design's figures: 6.79 kg over 4 harvests. */
const DESIGN_WEIGHTS = [1.52, 1.68, 2.05, 1.54];

/** Weekly sample harvests for the six months up to `today` (YYYY-MM-DD), rising slowly toward this month. */
export function sampleHarvests(today: string): Harvest[] {
  const [year, month] = today.split('-').map(Number);
  const out: Harvest[] = [];
  for (let back = 5; back >= 0; back--) {
    const d = new Date(Date.UTC(year, month - 1 - back, 1));
    const prefix = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    HARVEST_DAYS.forEach((day, i) => {
      const date = `${prefix}-${String(day).padStart(2, '0')}`;
      if (date > today) return;
      const kg = back ? DESIGN_WEIGHTS[i] - 0.06 * back + ((i * 7 + back * 3) % 5) * 0.03 : DESIGN_WEIGHTS[i];
      out.push({ id: `sample-${date}`, date, kg: Math.round(kg * 100) / 100, note: '' });
    });
  }
  return out;
}

export type AlertKind = 'clean_done' | 'cycle_start' | 'temp_high' | 'recovered' | 'ec_low' | 'ph_high';
export type SampleAlert = { id: string; kind: AlertKind; ms: number; value: number; ec?: number };
/** Oldest first, as in the reports design: cleaning, cycle start, then the water-quality alerts. */
const ALERT_ORDER: AlertKind[] = ['clean_done', 'cycle_start', 'temp_high', 'recovered', 'ec_low', 'ph_high'];
const seeded = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Six sample alerts spread over a month (YYYY-MM), only up to `today`. Values sit outside or near
 * the sensor ranges in model.ts so the alert text, monthly summary and statistics agree.
 */
export function sampleAlerts(month: string, today: string): SampleAlert[] {
  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const lastDay = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : daysInMonth;
  if (month > today.slice(0, 7)) return [];
  const base = year * 12 + m;
  const days = ALERT_ORDER.map((_, i) => 1 + Math.floor(seeded(base * 7 + i) * lastDay)).sort(
    (a, b) => a - b,
  );
  return ALERT_ORDER.map((kind, i) => {
    const r = seeded(base * 13 + i);
    const hour = 8 + Math.floor(seeded(base * 17 + i) * 8);
    const minute = Math.floor(seeded(base * 19 + i) * 60);
    const date = `${month}-${String(days[i]).padStart(2, '0')}`;
    const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const value =
      kind === 'ph_high'
        ? 7.3 + r * 0.9
        : kind === 'ec_low'
          ? 0.82 + r * 0.14
          : kind === 'temp_high'
            ? 30.6 + r * 2.2
            : kind === 'recovered'
              ? 6.6 + r * 0.3
              : 0;
    return {
      id: `${date}-${kind}`,
      kind,
      ms: parseBangkok(date, time),
      value: Math.round(value * 100) / 100,
      ec: kind === 'recovered' ? Math.round((1.15 + r * 0.1) * 100) / 100 : undefined,
    };
  });
}
