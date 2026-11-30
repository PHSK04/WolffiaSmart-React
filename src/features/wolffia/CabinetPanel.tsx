import { toast } from 'sonner';
import type { CabinetStatus } from '@/contexts/MachineContext';
import { useI18n } from '@/i18n/I18nProvider';
import { Asset, Notice, Pill } from './ui';

// One label per SystemState in firmware/greencrop_cabinet_web.
const stateLabels: Record<string, string> = {
  MAN_WAIT_TANK1: 'รอน้ำในถัง 1 เต็ม',
  MAN_CONFIRM_TANK1: 'ลูกลอยถัง 1 ทำงาน • ยืนยัน 5 วินาที',
  MAN_WAIT_START: 'ถัง 1 เต็มแล้ว • กด START ที่ตู้เพื่อสูบน้ำ',
  MAN_PUMPING: 'กำลังสูบน้ำจากถัง 1 ไปถัง 2',
  MAN_COMPLETE_ALARM: 'ถัง 2 เต็มแล้ว • เสียงเตือนจบงาน',
  MAN_COMPLETE: 'เสร็จแล้ว • เริ่มรอบใหม่เมื่อน้ำถัง 2 ลดลง',
  AUTO_IDLE: 'พร้อม • กด START ที่ตู้เพื่อเริ่ม',
  AUTO_WAIT_TANK1: 'รอน้ำในถัง 1 เต็ม',
  AUTO_CONFIRM_TANK1: 'ลูกลอยถัง 1 ทำงาน • ยืนยัน 5 วินาที',
  AUTO_PUMPING: 'กำลังสูบน้ำจากถัง 1 ไปถัง 2',
  AUTO_COMPLETE_ALARM: 'ถัง 2 เต็มแล้ว • เสียงเตือนจบงาน',
  AUTO_COMPLETE: 'เสร็จแล้ว • กด START ที่ตู้เพื่อเริ่มรอบถัดไป',
  FAULT_LOCK: 'ตู้ล็อกเพราะพบความผิดปกติ',
};

const faultLabels: Record<string, string> = {
  pump_timeout: 'ปั๊มทำงานครบ 10 นาทีแต่ถัง 2 ยังไม่เต็ม ตรวจปั๊ม ท่อ และลูกลอยถัง 2',
  selector_invalid: 'สวิตช์เลือกโหมด MANUAL/AUTO อ่านค่าไม่ได้ ตรวจสวิตช์และสายไฟ',
};

const formatDuration = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Read-only mirror of the pump cabinet. Mode, START and STOP stay on the cabinet itself. */
export function CabinetPanel({ cabinet, connected }: { cabinet: CabinetStatus; connected: boolean }) {
  const { t } = useI18n();
  // Nothing from an offline board is shown; the panel fills in again when it sends.
  if (!connected)
    return (
      <>
        <Notice>{t('ตู้ไม่ได้เชื่อมต่อ • สถานะจะแสดงเมื่อบอร์ดส่งข้อมูล')}</Notice>
        <small className="wf-cabinet-note">
          {t('สั่งงานด้วยปุ่มและสวิตช์หน้าตู้ • เว็บแสดงสถานะอย่างเดียว')}
        </small>
      </>
    );
  const tanks: [string, boolean][] = [
    ['ถัง 1', cabinet.tank1Full],
    ['ถัง 2', cabinet.tank2Full],
  ];
  return (
    <>
      <div className="wf-mode-tabs" role="group" aria-label={t('โหมดของตู้')}>
        {(['MANUAL', 'AUTO'] as const).map(m => (
          <button
            key={m}
            className={cabinet.mode === m ? 'active' : ''}
            aria-pressed={cabinet.mode === m}
            onClick={() => toast.info(t('เปลี่ยนโหมดได้ที่สวิตช์หน้าตู้'))}
          >
            {m === 'MANUAL' ? 'Manual' : 'Auto'}
          </button>
        ))}
      </div>
      <div className="wf-control-device" data-active={cabinet.pumpOn}>
        <span className="wf-icon-chip">
          <Asset name="imgIcon6" />
        </span>
        <div>
          <b>{t('ปั๊มน้ำ ถัง 1 → ถัง 2')}</b>
          <small>
            {cabinet.pumpOn
              ? t('สูบมาแล้ว {time} • ตัดเองที่ 10:00', { time: formatDuration(cabinet.pumpRunSeconds) })
              : t('หยุดอยู่')}
          </small>
        </div>
        <Pill tone={cabinet.pumpOn ? 'lime' : 'neutral'}>{cabinet.pumpOn ? t('ทำงาน') : t('หยุด')}</Pill>
      </div>
      <div className="wf-control-device" data-fault={cabinet.fault}>
        <span className="wf-icon-chip">
          <Asset name="imgIcon7" />
        </span>
        <div>
          <b>{t('สถานะตู้')}</b>
          <small>{t(stateLabels[cabinet.state] ?? cabinet.state)}</small>
        </div>
        {cabinet.alarmOn && <Pill tone="warn">{t('เสียงเตือน')}</Pill>}
      </div>
      <div className="wf-tanks">
        {tanks.map(([label, full]) => (
          <div key={label} className="wf-tank" data-full={full}>
            <i aria-hidden="true" />
            <span>{t(label)}</span>
            <b>{full ? t('เต็ม') : t('ยังไม่เต็ม')}</b>
          </div>
        ))}
      </div>
      {cabinet.fault && (
        <Notice danger>
          <b>FAULT</b> · {t(faultLabels[cabinet.faultCode ?? ''] ?? 'ดูสาเหตุได้ที่ Serial Monitor ของบอร์ด')}
          <br />
          {t('แก้ไขแล้วปิดและเปิดตู้ใหม่เพื่อรีเซ็ต')}
        </Notice>
      )}
      {cabinet.stopPressed && !cabinet.fault && (
        <Notice danger>{t('ปุ่ม STOP ถูกกดอยู่หรือสาย STOP ขาด ตู้จะไม่สูบน้ำจนกว่าจะปล่อย')}</Notice>
      )}
      {!cabinet.tempValid && <Notice>{t('อ่านเซนเซอร์อุณหภูมิไม่ได้ (จอตู้แสดง T:ERR)')}</Notice>}
      <small className="wf-cabinet-note">
        {t('สั่งงานด้วยปุ่มและสวิตช์หน้าตู้ • เว็บแสดงสถานะอย่างเดียว')}
      </small>
    </>
  );
}
