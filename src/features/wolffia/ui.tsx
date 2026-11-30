import { useId, type ReactNode, type InputHTMLAttributes, type ButtonHTMLAttributes } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { designAssets } from './designAssets';
import greencropLogo from './assets/greencrop-logo.png';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useI18n } from '@/i18n/I18nProvider';

export type AssetSet = keyof typeof designAssets;
export function Asset({
  set = '11:3',
  name,
  className = '',
  alt = '',
}: {
  set?: AssetSet;
  name: string;
  className?: string;
  alt?: string;
}) {
  const src = (designAssets[set] as Record<string, string>)[name];
  return src ? <img src={src} alt={alt} className={`wf-asset ${className}`} /> : null;
}
export function Action({
  children,
  className = '',
  variant,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline' | 'gradient' | 'danger' | 'lime' | 'ghost';
}) {
  return (
    <Button type="button" {...props} className={`wf-button wf-${variant || 'primary'} ${className}`}>
      {children}
    </Button>
  );
}
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <Card className={`wf-panel ${className}`}>{children}</Card>;
}
export function Field({
  label,
  icon,
  trailing,
  error,
  id: providedId,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  error?: string;
}) {
  const generatedId = useId();
  const id = providedId || generatedId;
  return (
    <div className="wf-field">
      <label htmlFor={id}>{label}</label>
      <div className={`wf-input-wrap ${error ? 'invalid' : ''}`}>
        {icon}
        <Input
          id={id}
          {...props}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {trailing}
      </div>
      {error && (
        <small id={`${id}-error`} className="wf-error">
          {error}
        </small>
      )}
    </div>
  );
}
export function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Switch
      className="wf-switch"
      aria-label={label}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
    />
  );
}
export function Pill({ children, tone = 'good' }: { children: ReactNode; tone?: string }) {
  return <span className={`wf-pill ${tone}`}>● {children}</span>;
}
export function Heading({
  title,
  description,
  icon,
  set = '11:3',
  right,
}: {
  title: string;
  description?: string;
  icon?: string;
  set?: AssetSet;
  right?: ReactNode;
}) {
  return (
    <div className="wf-card-heading">
      {icon && (
        <span className="wf-icon-chip">
          <Asset set={set} name={icon} />
        </span>
      )}
      <div>
        <h3>{title}</h3>
        {description && <small>{description}</small>}
      </div>
      {right}
    </div>
  );
}
export function Brand({ auth = false, onClick }: { auth?: boolean; onClick?: () => void }) {
  const { t } = useI18n();
  return (
    <button className="wf-brand" onClick={onClick} type="button" aria-label={t('WolffiaSmart หน้าหลัก')}>
      <span className="wf-brand-mark">
        <img src={greencropLogo} alt="" className="wf-asset" width={auth ? 30 : 28} height={auth ? 30 : 28} />
      </span>
      <span>
        <b>WolffiaSmart</b>
        <small>Smart Aquatic Farm</small>
      </span>
    </button>
  );
}
/** Language (TH/EN) and light/dark switches, shared by the dashboard nav and the auth panel. */
export function Preferences() {
  const { t, lang, setLang } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return (
    <div className="wf-prefs">
      <div className="wf-lang" role="group" aria-label={t('ภาษา')}>
        {(['th', 'en'] as const).map(l => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="wf-theme-toggle"
        aria-label={dark ? t('เปลี่ยนเป็นโหมดสว่าง') : t('เปลี่ยนเป็นโหมดมืด')}
        title={dark ? t('เปลี่ยนเป็นโหมดสว่าง') : t('เปลี่ยนเป็นโหมดมืด')}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </div>
  );
}
export function Notice({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return (
    <div role={danger ? 'alert' : 'status'} className={`wf-notice ${danger ? 'danger' : ''}`}>
      {children}
    </div>
  );
}
