export const sensors = {
  temperature: {
    label: 'อุณหภูมิน้ำ',
    title: 'อุณหภูมิน้ำในถังเพาะเลี้ยง',
    nav: 'อุณหภูมิ',
    sensor: 'DS18B20',
    value: 27.4,
    unit: '°C',
    min: 24,
    max: 30,
    domain: [20, 32],
    low: 26.1,
    avg: 27.5,
    high: 28.9,
    color: '#ff802b',
    set: '14:48',
    photo: 'imgPhoto',
    arc: 'imgArc',
    icon: 'imgIcon2',
    marker: 'imgMarker',
    description: 'ติดตามอุณหภูมิน้ำแบบเรียลไทม์จากเซ็นเซอร์ DS18B20',
    insight: 'อุณหภูมิอยู่ในช่วงเหมาะสมต่อการเจริญเติบโตของไข่ผำ ยังไม่ต้องเปิดพัดลมระบายความร้อน',
    series: [26.1, 26.8, 28.2, 28.9, 27.9, 27.2, 27.4],
  },
  ec: {
    label: 'ค่าการนำไฟฟ้า (EC)',
    title: 'ค่าการนำไฟฟ้า (EC)',
    nav: 'EC',
    sensor: 'EC sensor',
    value: 1.18,
    unit: 'mS/cm',
    min: 1,
    max: 1.6,
    domain: [0.6, 1.8],
    low: 1.12,
    avg: 1.18,
    high: 1.24,
    color: '#eab308',
    set: '14:253',
    photo: 'imgPhoto',
    arc: 'imgArc1',
    icon: 'imgIcon3',
    marker: 'imgMarker1',
    description: 'บอกความเข้มข้นของธาตุอาหารในน้ำ ใช้ควบคุมการเติมสารละลาย',
    insight: 'ธาตุอาหารอยู่ในช่วงเหมาะสม ระบบเติมสารละลายจะทำงานเมื่อค่าต่ำกว่า 1.0 mS/cm',
    series: [1.12, 1.15, 1.21, 1.24, 1.19, 1.16, 1.18],
  },
  ph: {
    label: 'ค่า pH',
    title: 'ค่าความเป็นกรด-ด่าง (pH)',
    nav: 'pH',
    sensor: 'NA521',
    value: 6.6,
    unit: 'pH',
    min: 6,
    max: 7,
    domain: [5, 8],
    low: 6.5,
    avg: 6.66,
    high: 6.9,
    color: '#21b5c5',
    set: '14:458',
    photo: 'imgPhoto',
    arc: 'imgArc2',
    icon: 'imgIcon4',
    marker: 'imgMarker2',
    description: 'ตรวจวัดความเป็นกรด-ด่างของน้ำด้วยเซ็นเซอร์ NA521',
    insight: 'ค่า pH อยู่ในช่วงเหมาะสม (6.0–7.0) น้ำมีความเป็นกรดอ่อน ๆ เหมาะกับการเพาะเลี้ยงไข่ผำ',
    series: [6.5, 6.6, 6.7, 6.5, 6.9, 6.8, 6.6],
  },
} as const;
export type SensorKey = keyof typeof sensors;
export type Page =
  'overview' | SensorKey | 'devices' | 'harvest' | 'profile' | 'notifications' | 'reports' | 'network';
export const pageLabels: Record<Page, string> = {
  overview: 'ภาพรวม',
  temperature: 'อุณหภูมิ',
  ec: 'EC',
  ph: 'pH',
  devices: 'อุปกรณ์',
  harvest: 'ผลผลิต',
  profile: 'โปรไฟล์',
  notifications: 'การแจ้งเตือน',
  reports: 'รายงาน',
  network: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้',
};
export function bangkokNow() {
  const p = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date())
    .split(' ');
  return { date: p[0], time: p[1] };
}
export function formatValue(key: SensorKey, value: number | null) {
  return value === null ? '—' : value.toFixed(key === 'temperature' ? 1 : 2);
}
export function readSaved<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
