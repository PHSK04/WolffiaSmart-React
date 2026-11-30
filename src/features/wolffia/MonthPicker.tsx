import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { bangkokNow } from './model';
import { useI18n } from '@/i18n/I18nProvider';

const monthNames = (locale: string) =>
  Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(locale, { month: 'long' }));
/** `stepper` adds previous/next month arrows; `select` is a single dropdown-style field. */
export function MonthPicker({
  value,
  onChange,
  variant = 'stepper',
  label,
}: {
  value: string;
  onChange: (month: string) => void;
  variant?: 'stepper' | 'select';
  label?: string;
}) {
  const { t, lang, locale } = useI18n();
  const months = monthNames(locale);
  /** Thai shows the Buddhist era (พ.ศ.), English the Gregorian year. */
  const yearLabel = (y: number) => (lang === 'th' ? y + 543 : y);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const selectedYear = Number(value.slice(0, 4));
  const selectedMonth = Number(value.slice(5)) - 1;
  const select = (month: string) => {
    onChange(month);
    setOpen(false);
  };
  const move = (delta: number) => {
    const d = new Date(selectedYear, selectedMonth + delta, 1);
    onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  return (
    <div className={`wf-month ${variant}`}>
      {variant === 'stepper' && (
        <button type="button" aria-label={t('เดือนก่อนหน้า')} onClick={() => move(-1)}>
          <ChevronLeft size={18} />
        </button>
      )}
      <Popover.Root
        open={open}
        onOpenChange={v => {
          setOpen(v);
          if (v) setYear(selectedYear);
        }}
      >
        <Popover.Trigger asChild>
          <button type="button" className="wf-month-trigger" aria-label={label || t('เลือกเดือนรายงาน')}>
            <CalendarDays size={19} />
            <span>
              {months[selectedMonth]} {yearLabel(selectedYear)}
            </span>
            {variant === 'select' && <ChevronDown size={18} className="wf-month-caret" />}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="wolffia wf-month-popover"
            sideOffset={10}
            align="center"
            collisionPadding={12}
            aria-label={label || t('เลือกเดือนรายงาน')}
            onOpenAutoFocus={e => {
              e.preventDefault();
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLButtonElement>('.wf-month-grid button[aria-pressed="true"]')
                  ?.focus(),
              );
            }}
          >
            <header>
              <button
                type="button"
                aria-label={t('ปีก่อนหน้า')}
                disabled={year <= 1900}
                onClick={() => setYear(v => v - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <div>
                <small>{t('เลือกเดือน')}</small>
                <strong aria-live="polite">
                  {lang === 'th' ? `พ.ศ. ${yearLabel(year)}` : yearLabel(year)}
                </strong>
              </div>
              <button
                type="button"
                aria-label={t('ปีถัดไป')}
                disabled={year >= 2100}
                onClick={() => setYear(v => v + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </header>
            <div
              className="wf-month-grid"
              onKeyDown={e => {
                const offsets: Record<string, number> = {
                  ArrowRight: 1,
                  ArrowLeft: -1,
                  ArrowDown: 3,
                  ArrowUp: -3,
                };
                if (!(e.key in offsets)) return;
                e.preventDefault();
                const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
                buttons[(index + offsets[e.key] + 12) % 12]?.focus();
              }}
            >
              {months.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={year === selectedYear && i === selectedMonth}
                  onClick={() => select(`${year}-${String(i + 1).padStart(2, '0')}`)}
                >
                  {name}
                </button>
              ))}
            </div>
            <footer>
              <button type="button" onClick={() => select(bangkokNow().date.slice(0, 7))}>
                {t('เดือนนี้')}
              </button>
              <Popover.Close asChild>
                <button type="button">{t('ปิด')}</button>
              </Popover.Close>
            </footer>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {variant === 'stepper' && (
        <button type="button" aria-label={t('เดือนถัดไป')} onClick={() => move(1)}>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}
