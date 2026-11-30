import { useState } from 'react';
import { toast } from 'sonner';
import { CirclePause, FlaskConical, Info, Play, Settings, Square, type LucideIcon } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { Heading, Panel, Pill } from './ui';

type Mode = 'AUTO' | 'MANUAL';
const MODE_NOTES: Record<Mode, string> = {
  AUTO: 'ระบบทำงานอัตโนมัติตามลำดับกระบวนการ',
  MANUAL: 'ผู้ใช้งานสามารถควบคุมการเริ่มและหยุดกระบวนการได้',
};

/**
 * Overview control card. Mock-up: the mode, START and STOP change this card only and are not
 * sent to the board yet.
 */
export function ControlCard({ preview }: { preview: boolean }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('AUTO');
  const [running, setRunning] = useState(true);
  const notice = {
    description: preview ? undefined : t('ต้นแบบ • ยังไม่ส่งคำสั่งไปที่บอร์ด'),
    duration: 2000,
  };

  const switchMode = () => {
    const next: Mode = mode === 'AUTO' ? 'MANUAL' : 'AUTO';
    setMode(next);
    // AUTO runs the process by itself; MANUAL waits for the user's START.
    setRunning(next === 'AUTO');
    toast.success(t('เปลี่ยนเป็นโหมด {mode}', { mode: next }), notice);
  };
  const start = () => {
    if (running) return toast.info(t('ระบบกำลังทำงานอยู่แล้ว'), notice);
    setRunning(true);
    toast.success(t('เริ่มกระบวนการแล้ว'), notice);
  };
  const stop = () => {
    if (!running) return toast.info(t('ระบบหยุดอยู่แล้ว'), notice);
    setRunning(false);
    toast.success(t('หยุดกระบวนการแล้ว'), notice);
  };

  const status: { icon: LucideIcon; title: string; detail: string; tone: string } = running
    ? {
        icon: FlaskConical,
        title: 'กำลังเติมสารและกวนน้ำ',
        detail: 'ปรับค่า pH และ EC ให้อยู่ในช่วงที่กำหนด',
        tone: 'running',
      }
    : mode === 'MANUAL'
      ? {
          icon: CirclePause,
          title: 'รอเริ่มทำงาน',
          detail: 'พร้อมรับคำสั่ง START จากผู้ใช้งาน',
          tone: 'idle',
        }
      : {
          icon: CirclePause,
          title: 'หยุดทำงานชั่วคราว',
          detail: 'กด START เพื่อกลับไปทำงานอัตโนมัติ',
          tone: 'idle',
        };
  const StatusIcon = status.icon;

  return (
    <Panel className="wf-control">
      <Heading
        title={t('ระบบควบคุม')}
        description={t('ESP32 • ถังเพาะเลี้ยงเดียว')}
        icon="imgIcon5"
        right={
          <button
            type="button"
            className="wf-mode-switch"
            onClick={switchMode}
            title={t('แตะเพื่อสลับโหมด AUTO / MANUAL')}
            aria-label={t('โหมด {mode} • แตะเพื่อสลับโหมด', { mode })}
          >
            <Pill tone="lime">{mode}</Pill>
          </button>
        }
      />
      <section className="wf-control-status" aria-live="polite">
        <h4>
          <Settings size={18} />
          {t('สถานะการทำงาน')}
        </h4>
        <div className={`wf-control-state ${status.tone}`}>
          <StatusIcon size={24} />
          <b>{t(status.title)}</b>
        </div>
        <small>{t(status.detail)}</small>
      </section>
      <section className="wf-control-actions">
        <h4>{t('ควบคุมการทำงาน')}</h4>
        <div>
          <button type="button" className="wf-control-start" onClick={start}>
            <Play size={18} fill="currentColor" />
            START
          </button>
          <button type="button" className="wf-control-stop" onClick={stop}>
            <Square size={16} fill="currentColor" />
            STOP
          </button>
        </div>
      </section>
      <div className="wf-control-mode">
        <Info size={22} />
        <div>
          <b>{t('โหมด {mode}', { mode })}</b>
          <small>{t(MODE_NOTES[mode])}</small>
        </div>
      </div>
    </Panel>
  );
}
