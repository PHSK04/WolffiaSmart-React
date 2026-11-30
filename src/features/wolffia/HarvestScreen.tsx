import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  ChartColumn,
  ChevronRight,
  Clock3,
  Download,
  ImagePlus,
  Plus,
  Save,
  ShoppingBasket,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react';
import { MinimalDatePicker } from '@/components/ui/minimal-date-picker';
import { downloadCsv } from '@/utils/download';
import { useI18n } from '@/i18n/I18nProvider';
import { MonthPicker } from './MonthPicker';
import { Action, Notice, Panel, Pill } from './ui';
import { bangkokNow, type Page } from './model';
import { sampleHarvests, type Harvest } from './sampleData';
import { downloadHarvestPdf } from './harvestPdf';
import bowlPhoto from './assets/harvest-bowl.jpg';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/png', 'image/jpeg'];
const HISTORY_ROWS = 3;
const byDate = (a: Harvest, b: Harvest) => a.date.localeCompare(b.date);
const sumKg = (rows: Harvest[]) => rows.reduce((total, r) => total + r.kg, 0);

function CardHead({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void; open?: boolean };
}) {
  return (
    <div className="wf-harvest-head">
      <span className="wf-harvest-chip">{icon}</span>
      <div>
        <h3>{title}</h3>
        <small>{description}</small>
      </div>
      {action && (
        <button
          type="button"
          className={`wf-harvest-more ${action.open ? 'open' : ''}`}
          aria-label={action.label}
          title={action.label}
          aria-expanded={action.open}
          onClick={action.onClick}
        >
          <ChevronRight size={20} />
        </button>
      )}
    </div>
  );
}

/** Mock-up only: harvests live in component state and are not sent to the API. */
export function HarvestScreen({ preview, navigate }: { preview: boolean; navigate: (p: Page) => void }) {
  const { t, lang, locale } = useI18n();
  const ids = useId();
  const pickerLocale = lang === 'en' ? 'EN' : 'TH';
  const today = bangkokNow().date;
  const thisMonth = today.slice(0, 7);
  // Sample rounds share the page's bowl photo so the PDF photo column has something to show.
  const [entries, setEntries] = useState<Harvest[]>(() =>
    sampleHarvests(today).map(h => ({ ...h, photo: bowlPhoto })),
  );
  // Before the first harvest of a month the cards open on the latest month that has data.
  const [startMonth] = useState(
    () => entries.reduce((last, r) => (r.date > last ? r.date : last), '').slice(0, 7) || thisMonth,
  );

  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState(preview ? '1.80' : '');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  // Saved rounds keep their photo's object URL for the PDF, so URLs are freed when the page closes.
  const photoUrls = useRef<string[]>([]);
  useEffect(() => () => photoUrls.current.forEach(url => URL.revokeObjectURL(url)), []);

  const [summaryMonth, setSummaryMonth] = useState(startMonth);
  const [historyMonth, setHistoryMonth] = useState(startMonth);
  const [showAll, setShowAll] = useState(false);

  const [scope, setScope] = useState<'month' | 'range'>('month');
  const [exportMonth, setExportMonth] = useState(startMonth);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [format, setFormat] = useState<'csv' | 'pdf'>('csv');
  const [busy, setBusy] = useState(false);

  const inMonth = (month: string) => entries.filter(r => r.date.startsWith(month)).sort(byDate);
  const summaryRows = inMonth(summaryMonth);
  const historyRows = inMonth(historyMonth);
  const summaryTotal = sumKg(summaryRows);

  const formatDate = (value: string) =>
    new Date(`${value}T12:00:00+07:00`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Bangkok',
    });

  const pickPhoto = (file?: File) => {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      setError(t('รองรับเฉพาะไฟล์ PNG หรือ JPG'));
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError(t('ไฟล์รูปต้องไม่เกิน 5 MB'));
      return;
    }
    setError('');
    if (photo) URL.revokeObjectURL(photo.url);
    const url = URL.createObjectURL(file);
    photoUrls.current.push(url);
    setPhoto({ name: file.name, url });
  };
  const resetPhoto = () => {
    setPhoto(null);
    if (fileInput.current) fileInput.current.value = '';
  };
  const removePhoto = () => {
    if (photo) URL.revokeObjectURL(photo.url);
    resetPhoto();
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const kg = Number(weight);
    if (!date) return setError(t('กรุณาเลือกวันที่เก็บเกี่ยว'));
    if (date > today) return setError(t('วันที่เก็บเกี่ยวต้องไม่เกินวันนี้'));
    if (!weight || !Number.isFinite(kg) || kg <= 0) return setError(t('กรุณากรอกน้ำหนักผลผลิตมากกว่า 0'));
    setError('');
    setEntries(list => [
      ...list,
      { id: `new-${Date.now()}`, date, kg: Math.round(kg * 100) / 100, note: note.trim(), photo: photo?.url },
    ]);
    setSummaryMonth(date.slice(0, 7));
    setHistoryMonth(date.slice(0, 7));
    setWeight('');
    setNote('');
    resetPhoto(); // the saved round now owns the photo
    toast.success(t('บันทึกผลผลิตแล้ว (ข้อมูลจำลอง)'), { duration: 2000 });
  };

  const exportRows = (
    scope === 'month'
      ? inMonth(exportMonth)
      : entries.filter(r => (!from || r.date >= from) && (!to || r.date <= to))
  ).sort(byDate);
  const download = async () => {
    if (scope === 'range' && (!from || !to)) return toast.error(t('กรุณาเลือกวันที่เริ่มต้นและสิ้นสุด'));
    if (scope === 'range' && from > to) return toast.error(t('วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด'));
    if (!exportRows.length) return toast.error(t('ไม่มีข้อมูลผลผลิตในช่วงที่เลือก'));
    const period = scope === 'month' ? exportMonth : `${from}_${to}`;
    setBusy(true);
    try {
      if (format === 'csv') {
        const header = [t('รอบที่'), t('วันที่เก็บเกี่ยว'), t('ผลผลิต (กก.)'), t('หมายเหตุ')];
        const rows = exportRows.map((r, i) => [i + 1, r.date, r.kg.toFixed(2), r.note]);
        downloadCsv(`wolffia-harvest-${period}.csv`, [header, ...rows]);
      } else {
        await downloadHarvestPdf(
          `wolffia-harvest-${period}.pdf`,
          scope === 'month' ? { month: exportMonth } : { from, to },
          exportRows,
        );
      }
      toast.success(t('ดาวน์โหลดแล้ว'), { duration: 2000 });
    } catch {
      toast.error(t('ดาวน์โหลดไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="wf-page-heading">
        <div>
          <h1>{t('ผลผลิต')}</h1>
          <p>{t('บันทึก จัดการ และสรุปข้อมูลการเก็บเกี่ยว')}</p>
        </div>
        <Pill tone="neutral">{t('ข้อมูลจำลอง')}</Pill>
      </div>

      <Panel className="wf-harvest-entry">
        <img className="wf-harvest-photo" src={bowlPhoto} alt={t('ไข่ผำที่เก็บเกี่ยวในชามสีขาว')} />
        <form className="wf-harvest-form" onSubmit={save} noValidate>
          <CardHead
            icon={<Plus size={26} />}
            title={t('เพิ่มผลผลิต')}
            description={t('บันทึกข้อมูลการเก็บเกี่ยวใหม่')}
          />
          <div className="wf-harvest-fields">
            <div className="wf-harvest-rows">
              <div className="wf-harvest-row">
                <span className="wf-harvest-label">
                  {t('วันที่เก็บเกี่ยว')}
                  <i aria-hidden="true">*</i>
                </span>
                <MinimalDatePicker
                  className="wf-harvest-date"
                  value={date}
                  onChange={setDate}
                  ariaLabel={t('วันที่เก็บเกี่ยว')}
                  locale={pickerLocale}
                />
              </div>
              <div className="wf-harvest-row">
                <label className="wf-harvest-label" htmlFor={`${ids}-weight`}>
                  {t('น้ำหนักผลผลิต')}
                  <i aria-hidden="true">*</i>
                </label>
                <div className="wf-input-wrap wf-harvest-weight">
                  <input
                    id={`${ids}-weight`}
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    value={weight}
                    onChange={e => setWeight(e.target.value)}
                    required
                  />
                  <span>{t('กก.')}</span>
                </div>
              </div>
              <div className="wf-harvest-row top">
                <label className="wf-harvest-label" htmlFor={`${ids}-note`}>
                  {t('หมายเหตุ')}
                </label>
                <textarea
                  id={`${ids}-note`}
                  className="wf-harvest-note"
                  rows={3}
                  maxLength={300}
                  placeholder={t('เช่น คุณภาพดี ความหนาแน่นสูง')}
                  value={note}
                  onChange={e => setNote(e.target.value)}
                />
              </div>
            </div>
            <div className="wf-harvest-upload">
              <span className="wf-harvest-label">{t('รูปภาพ (ถ้ามี)')}</span>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg"
                hidden
                onChange={e => pickPhoto(e.target.files?.[0])}
              />
              {photo ? (
                <div className="wf-harvest-drop has-photo">
                  <img src={photo.url} alt={t('รูปผลผลิตที่เลือก')} />
                  <div>
                    <small title={photo.name}>{photo.name}</small>
                    <button type="button" aria-label={t('ลบรูป')} onClick={removePhoto}>
                      <X size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="wf-harvest-drop"
                  onClick={() => fileInput.current?.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => {
                    e.preventDefault();
                    pickPhoto(e.dataTransfer.files[0]);
                  }}
                >
                  <ImagePlus size={34} />
                  <b>{t('เลือกไฟล์รูปภาพ')}</b>
                  <small>{t('PNG, JPG (สูงสุด 5 MB)')}</small>
                </button>
              )}
            </div>
          </div>
          {error && <Notice danger>{error}</Notice>}
          <Action type="submit" className="wf-full wf-harvest-save">
            <Save size={20} />
            {t('บันทึกผลผลิต')}
          </Action>
        </form>
      </Panel>

      <div className="wf-harvest-grid">
        <Panel className="wf-harvest-card">
          <CardHead
            icon={<ChartColumn size={24} />}
            title={t('สรุปผลผลิต')}
            description={t('ภาพรวมผลผลิตในช่วงเวลาที่เลือก')}
            action={{ label: t('ไปหน้ารายงาน'), onClick: () => navigate('reports') }}
          />
          <MonthPicker
            variant="select"
            value={summaryMonth}
            onChange={setSummaryMonth}
            label={t('เดือนของสรุปผลผลิต')}
          />
          <div className="wf-harvest-stats">
            <div>
              <ShoppingBasket size={26} />
              <small>{t('ผลผลิตรวม')}</small>
              <b>
                {summaryTotal.toFixed(2)} <small>{t('กก.')}</small>
              </b>
            </div>
            <div>
              <Sprout size={26} />
              <small>{t('จำนวนรอบ\nการเก็บเกี่ยว')}</small>
              <b>
                {summaryRows.length} <small>{t('รอบ')}</small>
              </b>
            </div>
            <div>
              <TrendingUp size={26} />
              <small>{t('ผลผลิตเฉลี่ย\nต่อรอบ')}</small>
              <b>
                {summaryRows.length ? (summaryTotal / summaryRows.length).toFixed(2) : '—'}{' '}
                <small>{t('กก.')}</small>
              </b>
            </div>
          </div>
        </Panel>

        <Panel className="wf-harvest-card">
          <CardHead
            icon={<Clock3 size={24} />}
            title={t('ประวัติการเก็บเกี่ยว')}
            description={t('ดูและจัดการข้อมูลการเก็บเกี่ยวที่ผ่านมา')}
            action={
              historyRows.length > HISTORY_ROWS
                ? {
                    label: showAll ? t('ย่อรายการ') : t('ดูทั้งหมด'),
                    onClick: () => setShowAll(v => !v),
                    open: showAll,
                  }
                : undefined
            }
          />
          <MonthPicker
            variant="select"
            value={historyMonth}
            onChange={setHistoryMonth}
            label={t('เดือนของประวัติการเก็บเกี่ยว')}
          />
          <div className="wf-table-scroll">
            <table className="wf-table wf-harvest-table">
              <thead>
                <tr>
                  <th>{t('รอบที่')}</th>
                  <th>{t('วันที่เก็บเกี่ยว')}</th>
                  <th>{t('ผลผลิต (กก.)')}</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.slice(0, showAll ? undefined : HISTORY_ROWS).map((r, i) => (
                  <tr key={r.id} title={r.note || undefined}>
                    <td>{i + 1}</td>
                    <td>{formatDate(r.date)}</td>
                    <td>{r.kg.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!historyRows.length && <div className="wf-empty">{t('ยังไม่มีการเก็บเกี่ยวในเดือนนี้')}</div>}
          </div>
        </Panel>

        <Panel className="wf-harvest-card">
          <CardHead
            icon={<Download size={24} />}
            title={t('ดาวน์โหลดข้อมูล')}
            description={t('ส่งออกข้อมูลผลผลิต')}
            action={{ label: t('ไปหน้ารายงาน'), onClick: () => navigate('reports') }}
          />
          <fieldset className="wf-harvest-options">
            <legend>{t('เลือกช่วงข้อมูล')}</legend>
            <div className="wf-harvest-option">
              <label className="wf-harvest-radio">
                <input
                  type="radio"
                  name={`${ids}-scope`}
                  checked={scope === 'month'}
                  onChange={() => setScope('month')}
                />
                {t('รายเดือน')}
              </label>
              <MonthPicker
                variant="select"
                value={exportMonth}
                onChange={m => {
                  setExportMonth(m);
                  setScope('month');
                }}
                label={t('เดือนที่จะดาวน์โหลด')}
              />
            </div>
            <div className="wf-harvest-option">
              <label className="wf-harvest-radio">
                <input
                  type="radio"
                  name={`${ids}-scope`}
                  checked={scope === 'range'}
                  onChange={() => setScope('range')}
                />
                {t('ช่วงวันที่')}
              </label>
              <div className="wf-harvest-range">
                <MinimalDatePicker
                  className="wf-harvest-date small"
                  value={from}
                  onChange={v => {
                    setFrom(v);
                    setScope('range');
                  }}
                  placeholder={t('เริ่มวันที่')}
                  ariaLabel={t('วันที่เริ่มต้น')}
                  locale={pickerLocale}
                />
                <span aria-hidden="true">–</span>
                <MinimalDatePicker
                  className="wf-harvest-date small"
                  value={to}
                  onChange={v => {
                    setTo(v);
                    setScope('range');
                  }}
                  placeholder={t('สิ้นสุดวันที่')}
                  ariaLabel={t('วันที่สิ้นสุด')}
                  locale={pickerLocale}
                />
              </div>
            </div>
          </fieldset>
          <fieldset className="wf-harvest-options format">
            <legend>{t('รูปแบบไฟล์')}</legend>
            <div className="wf-harvest-option">
              {(['csv', 'pdf'] as const).map(f => (
                <label className="wf-harvest-radio" key={f}>
                  <input
                    type="radio"
                    name={`${ids}-format`}
                    checked={format === f}
                    onChange={() => setFormat(f)}
                  />
                  {f === 'csv' ? 'CSV (.csv)' : 'PDF (.pdf)'}
                </label>
              ))}
              <Action className="wf-harvest-download" onClick={download} disabled={busy}>
                <Download size={18} />
                {t('ดาวน์โหลด')}
              </Action>
            </div>
          </fieldset>
        </Panel>
      </div>
    </>
  );
}
