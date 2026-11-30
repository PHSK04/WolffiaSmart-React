import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  PartyPopper,
  ShieldCheck,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { authService } from '@/features/auth/services/authService';
import { GoogleIcon, LineIcon, SocialAuth } from '@/features/auth/components/SocialAuth';
import { Action, Asset, Brand, Field, Notice, Preferences } from './ui';
import { readSaved } from './model';
import { useI18n } from '@/i18n/I18nProvider';

export const authScenes = {
  login: 'เข้าสู่ระบบ',
  'login-error': 'เข้าสู่ระบบ — Error',
  'login-success': 'เข้าสู่ระบบสำเร็จ',
  register: 'สมัครสมาชิก — ข้อมูลบัญชี',
  'register-error': 'อีเมลถูกใช้แล้ว',
  'register-otp': 'สมัครสมาชิก — ยืนยันอีเมล',
  farm: 'ตั้งค่าฟาร์ม',
  welcome: 'สมัครสมาชิกสำเร็จ',
  forgot: 'ลืมรหัสผ่าน',
  otp: 'ยืนยัน OTP',
  reset: 'ตั้งรหัสผ่านใหม่',
  'reset-success': 'เปลี่ยนรหัสผ่านสำเร็จ',
} as const;
export type AuthScene = keyof typeof authScenes;
export function AuthScreens({
  scene,
  navigate,
  preview,
  enter,
  resetToken = '',
}: {
  scene: AuthScene;
  navigate: (s: AuthScene) => void;
  preview: boolean;
  enter: () => void;
  resetToken?: string;
}) {
  const { t } = useI18n();
  const auth = useAuth();
  const [email, setEmail] = useState(preview ? 'farmer@wolffia.co' : '');
  const [password, setPassword] = useState(preview ? 'Preview123!' : '');
  const [confirm, setConfirm] = useState('');
  const [first, setFirst] = useState(preview ? t('สมชาย') : '');
  const [last, setLast] = useState(preview ? t('ใจดี') : '');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [help, setHelp] = useState(false);
  const [otp, setOtp] = useState(Array(6).fill('') as string[]);
  const [cooldown, setCooldown] = useState(0);
  const [farm, setFarm] = useState(() =>
    readSaved(preview ? 'wolffia-preview-farm' : `wolffia-farm:${auth.user?.id}`, {
      name: 'ฟาร์มไข่ผำบ้านสวน',
      province: 'เชียงใหม่',
      tanks: 2,
      goals: ['ขายผลผลิตสด', 'งานวิจัย / การศึกษา'],
    }),
  );
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    setError('');
    setMessage('');
  }, [scene]);
  useEffect(() => {
    if (!cooldown) return;
    const id = window.setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  const back = () => navigate('login');
  const passwordIcon = <Asset set="19:379" name="imgFrame2" />;
  const eye = (
    <button
      type="button"
      className="wf-eye"
      onClick={() => setShow(s => !s)}
      aria-label={show ? t('ซ่อนรหัสผ่าน') : t('แสดงรหัสผ่าน')}
    >
      {show ? <EyeOff size={20} /> : <Asset set="19:379" name="imgFrame" />}
    </button>
  );
  const passwordField = (label = t('รหัสผ่าน'), isConfirm = false) => (
    <Field
      label={label}
      name={isConfirm ? 'confirm' : 'password'}
      type={show ? 'text' : 'password'}
      value={isConfirm ? confirm : password}
      onChange={e => (isConfirm ? setConfirm(e.target.value) : setPassword(e.target.value))}
      minLength={scene === 'login' || scene === 'login-error' ? 6 : 8}
      autoComplete={scene.startsWith('login') ? 'current-password' : 'new-password'}
      icon={passwordIcon}
      trailing={!isConfirm ? eye : undefined}
      required
      error={isConfirm && confirm && confirm !== password ? t('รหัสผ่านไม่ตรงกัน') : undefined}
    />
  );
  const emailField = (
    <Field
      label={t('อีเมล')}
      name="email"
      type="email"
      value={email}
      onChange={e => setEmail(e.target.value)}
      icon={<Asset set="19:379" name="imgFrame1" />}
      autoComplete="email"
      required
    />
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setMessage('');
    if ((scene === 'register' || scene === 'register-error' || scene === 'reset') && password !== confirm) {
      setError(t('รหัสผ่านไม่ตรงกัน'));
      return;
    }
    setBusy(true);
    try {
      if (scene === 'login' || scene === 'login-error') {
        if (preview) {
          navigate('login-success');
          return;
        }
        await auth.login(email, password);
        navigate('login-success');
      } else if (scene === 'register' || scene === 'register-error') {
        if (!accepted) throw new Error(t('กรุณายอมรับข้อกำหนดการใช้งาน'));
        if (preview) {
          setCooldown(52);
          navigate('register-otp');
          return;
        }
        await auth.register(email, password, `${first} ${last}`.trim());
        navigate('farm');
      } else if (scene === 'forgot') {
        if (preview) {
          setCooldown(45);
          navigate('otp');
          return;
        }
        await authService.passwordRecovery({ email });
        setMessage(
          t('หากอีเมลนี้มีบัญชีอยู่ ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้ กรุณาตรวจสอบกล่องจดหมายและสแปม'),
        );
      } else if (scene === 'otp' || scene === 'register-otp') {
        if (otp.join('').length !== 6) throw new Error(t('กรุณากรอกรหัส OTP ให้ครบ 6 หลัก'));
        // OTP screens model the Figma prototype. Production recovery uses the existing signed email link.
        if (!preview) throw new Error(t('กรุณาใช้ลิงก์ยืนยันที่ได้รับทางอีเมล'));
        navigate(scene === 'otp' ? 'reset' : 'farm');
      } else if (scene === 'reset') {
        if (!preview) {
          const token = resetToken;
          if (!token) throw new Error(t('กรุณาเปิดลิงก์ตั้งรหัสผ่านจากอีเมล หรือขอลิงก์ใหม่'));
          await authService.passwordRecovery({ token, password });
        }
        navigate('reset-success');
      } else if (scene === 'farm') {
        const key = preview ? 'wolffia-preview-farm' : `wolffia-farm:${auth.user?.id}`;
        localStorage.setItem(key, JSON.stringify(farm));
        if (!preview && auth.user) await auth.updateProfile({ location: `${farm.name} · ${farm.province}` });
        navigate('welcome');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('ไม่สามารถดำเนินการได้ กรุณาลองอีกครั้ง'));
    } finally {
      setBusy(false);
    }
  };
  const steps = (register = false, current = 0) => (
    <div className="wf-steps">
      {(register
        ? ['ข้อมูลบัญชี', 'ยืนยันอีเมล', 'ตั้งค่าฟาร์ม']
        : ['กรอกอีเมล', 'ยืนยัน OTP', 'ตั้งรหัสใหม่']
      ).map((s, i) => (
        <span key={s} className={i <= current ? 'active' : ''}>
          <b>{i < current ? <Check size={12} /> : i + 1}</b>
          {t(s)}
        </span>
      ))}
    </div>
  );
  const submitButton = (text: string) => (
    <Action type="submit" variant="gradient" className="wf-full" disabled={busy}>
      {busy ? t('กำลังดำเนินการ…') : text}
    </Action>
  );
  const strength = [
    password.length >= 8,
    /\d/.test(password),
    /[A-Z]/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length;
  const strengthMeter = (
    <div className="wf-strength">
      <div>
        {[1, 2, 3, 4].map(i => (
          <i key={i} className={strength >= i ? 'filled' : ''} />
        ))}
      </div>
      <small>
        {t('ความปลอดภัย:')}{' '}
        {strength >= 3 ? t('ดี') : strength >= 2 ? t('ปานกลาง') : t('อย่างน้อย 8 ตัวอักษร')}
      </small>
    </div>
  );
  const social = preview ? (
    <div className="wf-social">
      <Action variant="outline" onClick={() => navigate('login-success')}>
        <GoogleIcon />
        Google
      </Action>
      <Action variant="outline" onClick={() => navigate('login-success')}>
        <LineIcon />
        LINE
      </Action>
    </div>
  ) : (
    <div className="wf-social-live">
      <SocialAuth
        providers={['Google', 'LINE']}
        tone="light"
        showDivider={false}
        onLoginSuccess={() => navigate('login-success')}
      />
    </div>
  );
  const loginError =
    scene === 'login-error'
      ? t('อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบและลองอีกครั้ง')
      : scene === 'register-error'
        ? t('อีเมลนี้ถูกใช้งานแล้ว ลองเข้าสู่ระบบหรือลืมรหัสผ่าน')
        : '';
  let content;
  if (scene === 'login' || scene === 'login-error' || scene === 'register' || scene === 'register-error') {
    const registering = scene.startsWith('register');
    content = (
      <>
        <div className="wf-auth-tabs">
          <button type="button" className={!registering ? 'active' : ''} onClick={back}>
            {t('เข้าสู่ระบบ')}
          </button>
          <button type="button" className={registering ? 'active' : ''} onClick={() => navigate('register')}>
            {t('สมัครสมาชิก')}
          </button>
        </div>
        <div>
          <h2>{registering ? t('สร้างบัญชีฟาร์มของคุณ') : t('ยินดีต้อนรับกลับมา')}</h2>
          <p>
            {registering
              ? t('ขั้นที่ 1 จาก 3 • ใช้เวลาไม่ถึง 1 นาที')
              : t('เข้าสู่ระบบเพื่อดูสถานะฟาร์มไข่ผำของคุณ')}
          </p>
        </div>
        {registering && (
          <div className="wf-two-col">
            <Field
              label={t('ชื่อ')}
              value={first}
              onChange={e => setFirst(e.target.value)}
              autoComplete="given-name"
              required
            />
            <Field
              label={t('นามสกุล')}
              value={last}
              onChange={e => setLast(e.target.value)}
              autoComplete="family-name"
              required
            />
          </div>
        )}
        {loginError && <Notice danger>{loginError}</Notice>}
        {emailField}
        {registering ? (
          <>
            <div className="wf-two-col">
              {passwordField()}
              {passwordField(t('ยืนยันรหัสผ่าน'), true)}
            </div>
            {strengthMeter}
            <label className="wf-check">
              <Checkbox checked={accepted} onCheckedChange={v => setAccepted(v === true)} />
              {t('ฉันยอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว')}
            </label>
          </>
        ) : (
          <>
            {passwordField()}
            <div className="wf-between">
              <label className="wf-check">
                <Checkbox checked={remember} onCheckedChange={v => setRemember(v === true)} />
                {t('จดจำฉันไว้ 30 วัน')}
              </label>
              <button type="button" className="wf-text-link" onClick={() => navigate('forgot')}>
                {t('ลืมรหัสผ่าน?')}
              </button>
            </div>
          </>
        )}
        {submitButton(registering ? t('สร้างบัญชี →') : t('เข้าสู่ระบบ →'))}
        <div className="wf-divider">{registering ? t('หรือสมัครด้วย') : t('หรือดำเนินการต่อด้วย')}</div>
        {social}
      </>
    );
  } else if (scene === 'forgot')
    content = (
      <>
        {steps()}
        <span className="wf-success-icon">
          <Asset set="19:570" name="imgIcon5" />
        </span>
        <h2>{t('ลืมรหัสผ่าน?')}</h2>
        <p>
          {preview
            ? t('กรอกอีเมลที่ใช้สมัคร เราจะส่งรหัส OTP 6 หลักให้เพื่อยืนยันตัวตน')
            : t('กรอกอีเมลที่ใช้สมัคร เพื่อรับลิงก์ตั้งรหัสผ่านใหม่')}
        </p>
        {emailField}
        {submitButton(preview ? t('ส่งรหัส OTP') : t('ส่งลิงก์ตั้งรหัสผ่าน'))}
        <button className="wf-text-link wf-center" type="button" onClick={back}>
          {t('‹ กลับไปหน้าเข้าสู่ระบบ')}
        </button>
      </>
    );
  else if (scene === 'otp' || scene === 'register-otp')
    content = (
      <>
        {steps(scene === 'register-otp', 1)}
        <span className="wf-success-icon">
          <Asset set="38:1380" name="imgIcon6" />
        </span>
        <h2>{scene === 'register-otp' ? t('ยืนยันอีเมลของคุณ') : t('กรอกรหัส OTP')}</h2>
        <p>
          {t('เราส่งรหัส 6 หลักไปที่')} {email || 'farmer@wolffia.co'}
          <br />
          {t('กรุณากรอกภายใน 5 นาที')}
        </p>
        <div
          className="wf-otp"
          onPaste={e => {
            const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (digits) {
              e.preventDefault();
              setOtp(Array.from({ length: 6 }, (_, i) => digits[i] || ''));
              otpRefs.current[Math.min(digits.length, 5)]?.focus();
            }
          }}
        >
          {otp.map((digit, i) => (
            <input
              key={i}
              ref={el => {
                otpRefs.current[i] = el;
              }}
              aria-label={t('รหัส OTP หลักที่ {digit}', { digit: i + 1 })}
              value={digit}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={1}
              onKeyDown={e => {
                if (e.key === 'Backspace' && !digit && i) otpRefs.current[i - 1]?.focus();
              }}
              onChange={e => {
                const v = e.target.value.replace(/\D/g, '').slice(-1);
                setOtp(o => o.map((d, j) => (j === i ? v : d)));
                if (v) otpRefs.current[i + 1]?.focus();
              }}
            />
          ))}
        </div>
        {submitButton(scene === 'register-otp' ? t('ยืนยันอีเมล →') : t('ยืนยันรหัส'))}
        <button
          type="button"
          className="wf-text-link wf-center"
          disabled={cooldown > 0}
          onClick={() => {
            setCooldown(60);
            setMessage(t('ส่งรหัสอีกครั้งแล้ว (โหมดพรีวิว)'));
          }}
        >
          <Clock3 size={14} />
          {cooldown
            ? t('ส่งรหัสใหม่ได้ใน 00:{seconds}', { seconds: String(cooldown).padStart(2, '0') })
            : t('ส่งรหัสอีกครั้ง')}
        </button>
        <button
          type="button"
          className="wf-text-link wf-center"
          onClick={() => navigate(scene === 'register-otp' ? 'register' : 'forgot')}
        >
          {t('‹ เปลี่ยนอีเมล')}
        </button>
      </>
    );
  else if (scene === 'reset')
    content = (
      <>
        {steps(false, 2)}
        <h2>{t('ตั้งรหัสผ่านใหม่')}</h2>
        <p>{t('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสที่เคยใช้ล่าสุด')}</p>
        {passwordField(t('รหัสผ่านใหม่'))}
        {strengthMeter}
        <small>{t('✓ อย่างน้อย 8 ตัวอักษร　✓ มีตัวเลขอย่างน้อย 1 ตัว')}</small>
        {passwordField(t('ยืนยันรหัสผ่านใหม่'), true)}
        {submitButton(t('บันทึกรหัสผ่านใหม่'))}
      </>
    );
  else if (scene === 'farm')
    content = (
      <>
        {steps(true, 2)}
        <h2>{t('ตั้งค่าฟาร์มของคุณ 🏡')}</h2>
        <p>{t('ข้อมูลนี้ใช้แสดงบนแดชบอร์ดและรายงานประจำเดือน แก้ไขภายหลังได้')}</p>
        <Field
          label={t('ชื่อฟาร์ม')}
          value={farm.name}
          onChange={e => setFarm(f => ({ ...f, name: e.target.value }))}
          required
        />
        <label className="wf-field">
          {t('จังหวัด')}
          <select value={farm.province} onChange={e => setFarm(f => ({ ...f, province: e.target.value }))}>
            {[
              'เชียงใหม่',
              'เชียงราย',
              'กรุงเทพมหานคร',
              'ขอนแก่น',
              'นครราชสีมา',
              'ลำพูน',
              'ลำปาง',
              'อื่น ๆ',
            ].map(p => (
              <option key={p} value={p}>
                {t(p)}
              </option>
            ))}
          </select>
        </label>
        <div className="wf-field">
          <label>{t('จำนวนถังเพาะเลี้ยง')}</label>
          <div className="wf-stepper">
            <Action
              variant="ghost"
              aria-label={t('ลดจำนวนถัง')}
              onClick={() => setFarm(f => ({ ...f, tanks: Math.max(1, f.tanks - 1) }))}
            >
              −
            </Action>
            <b>{t('{n} ถัง', { n: farm.tanks })}</b>
            <Action
              variant="ghost"
              aria-label={t('เพิ่มจำนวนถัง')}
              onClick={() => setFarm(f => ({ ...f, tanks: Math.min(99, f.tanks + 1) }))}
            >
              +
            </Action>
          </div>
        </div>
        <div className="wf-field">
          <label>{t('เป้าหมายการใช้งาน (เลือกได้หลายข้อ)')}</label>
          <div className="wf-goals">
            {['ขายผลผลิตสด', 'ใช้ในครัวเรือน', 'งานวิจัย / การศึกษา'].map(g => (
              <button
                type="button"
                key={g}
                aria-pressed={farm.goals.includes(g)}
                className={farm.goals.includes(g) ? 'active' : ''}
                onClick={() =>
                  setFarm(f => ({
                    ...f,
                    goals: f.goals.includes(g) ? f.goals.filter(x => x !== g) : [...f.goals, g],
                  }))
                }
              >
                {farm.goals.includes(g) && '✓ '}
                {t(g)}
              </button>
            ))}
          </div>
        </div>
        {submitButton(t('เสร็จสิ้นการสมัคร →'))}
        <button type="button" className="wf-text-link wf-center" onClick={() => navigate('welcome')}>
          {t('ข้ามไปก่อน ตั้งค่าภายหลัง')}
        </button>
      </>
    );
  else
    content = (
      <div className="wf-auth-success">
        <span className="wf-success-icon">
          {scene === 'welcome' ? (
            <Asset set="38:1753" name="imgIcon5" />
          ) : scene === 'reset-success' ? (
            <Asset set="20:648" name="imgIcon5" />
          ) : (
            <Asset set="54:1472" name="imgIcon5" />
          )}
        </span>
        <h2>
          {scene === 'welcome'
            ? t('ยินดีต้อนรับสู่ WolffiaSmart')
            : scene === 'reset-success'
              ? t('เปลี่ยนรหัสผ่านสำเร็จ')
              : t('เข้าสู่ระบบสำเร็จ!')}
        </h2>
        <p>
          {scene === 'reset-success'
            ? t('รหัสผ่านของคุณถูกอัปเดตแล้ว กรุณาเข้าสู่ระบบอีกครั้ง')
            : t('ยินดีต้อนรับ {name} 👋', { name: auth.user?.name || first || t('คุณสมชาย') })}
        </p>
        {scene !== 'reset-success' && (
          <div className="wf-account-summary">
            <span>
              {t('ชื่อบัญชี')} <b>{auth.user?.name || `${first} ${last}`}</b>
            </span>
            <span>
              {t('อีเมล')} <b>{auth.user?.email || email}</b>
            </span>
            <span>
              {t('ฟาร์ม')}{' '}
              <b>
                {farm.name} • {t('{n} ถัง', { n: farm.tanks })}
              </b>
            </span>
          </div>
        )}
        <Action variant="gradient" className="wf-full" onClick={scene === 'reset-success' ? back : enter}>
          {scene === 'reset-success' ? t('ไปหน้าเข้าสู่ระบบ') : t('ไปที่แดชบอร์ด →')}
        </Action>
        {scene === 'welcome' && (
          <Notice>{t('เชื่อมต่อ ESP32 ได้ภายหลังที่เมนู อุปกรณ์ → เพิ่มอุปกรณ์')}</Notice>
        )}
      </div>
    );
  return (
    <main className="wolffia wf-auth" data-screen={scene}>
      <div className="wf-auth-backdrop" aria-hidden="true">
        <Asset set="19:379" name="imgAuthBackdrop" className="wf-cover" />
        <div className="wf-auth-wash" />
        {['imgOrb', 'imgOrb1', 'imgOrb2', 'imgOrb3', 'imgOrb4', 'imgOrb5', 'imgOrb6'].map((name, i) => (
          <span key={name} className={`wf-orb orb-${i}`}>
            <Asset set="19:379" name={name} />
          </span>
        ))}
      </div>
      <section className="wf-auth-hero">
        <Brand auth />
        <div className="wf-hero-copy">
          <span className="wf-hero-tag">
            <Asset set="19:379" name="imgIcon1" />
            {t('IoT สำหรับฟาร์มไข่ผำ • ESP32')}
          </span>
          <h1>
            {t('ดูแลฟาร์มไข่ผำ')}
            <br />
            {t('ได้')}
            <span>{t('ทุกที่')}</span> {t('ทุกเวลา')}
          </h1>
          <p>
            {t(
              'รู้ค่าอุณหภูมิ EC และ pH ของน้ำแบบเรียลไทม์ ระบบสั่งปั๊มและเติมสารละลายให้อัตโนมัติ พร้อมรายงานผลผลิตทุกเดือน',
            )}
          </p>
          <div className="wf-hero-metrics">
            {[
              {
                title: 'อุณหภูมิ',
                value: '27.4',
                unit: '°C',
                icon: 'imgIcon2',
                spark: 'imgSpark',
                color: '#fa944a',
              },
              {
                title: 'EC',
                value: '1.18',
                unit: 'mS/cm',
                icon: 'imgIcon3',
                spark: 'imgSpark1',
                color: '#eab308',
              },
              {
                title: 'pH',
                value: '6.60',
                unit: '',
                icon: 'imgIcon4',
                spark: 'imgSpark2',
                color: '#2bb3c0',
              },
            ].map(m => (
              <div key={m.title} className="wf-hero-metric">
                <div>
                  <span style={{ background: m.color }}>
                    <Asset set="19:379" name={m.icon} />
                  </span>
                  {t(m.title)}
                </div>
                <b>
                  {m.value}
                  <small>{m.unit}</small>
                </b>
                <Asset set="19:379" name={m.spark} />
              </div>
            ))}
          </div>
        </div>
        <footer>{t('© 2026 WolffiaSmart　•　นโยบายความเป็นส่วนตัว　•　ข้อกำหนดการใช้งาน')}</footer>
      </section>
      <section className="wf-auth-panel">
        <header>
          <Preferences />
          <button type="button" onClick={() => setHelp(true)}>
            {t('ต้องการความช่วยเหลือ?')}
          </button>
        </header>
        <form
          onSubmit={submit}
          className={`wf-auth-form ${scene.startsWith('register') || scene === 'farm' ? 'compact' : ''}`}
        >
          {content}
          {error && <Notice danger>{error}</Notice>}
          {message && <Notice>{message}</Notice>}
        </form>
        <footer>
          <LockKeyhole size={12} />
          {t('เชื่อมต่อแบบเข้ารหัส ข้อมูลฟาร์มของคุณปลอดภัย')}
        </footer>
      </section>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="wolffia wf-modal">
          <DialogTitle>{t('ต้องการความช่วยเหลือ?')}</DialogTitle>
          <DialogDescription>
            {t(
              'หากเข้าสู่ระบบไม่ได้ ให้ตรวจสอบอีเมลและรหัสผ่าน หรือเลือก “ลืมรหัสผ่าน” เพื่อรับลิงก์ตั้งรหัสผ่านใหม่',
            )}
          </DialogDescription>
          <Action
            onClick={() => {
              setHelp(false);
              navigate('forgot');
            }}
          >
            {t('กู้คืนบัญชี')}
          </Action>
          <p>{t('หากเชื่อมต่อ ESP32 ไม่ได้ ให้ตรวจสอบ Wi-Fi และไฟเลี้ยงของอุปกรณ์')}</p>
        </DialogContent>
      </Dialog>
    </main>
  );
}
