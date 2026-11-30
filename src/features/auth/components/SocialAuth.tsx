import { reportAuthError } from '../services/authError';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '../contexts/AuthContext';
import { useEffect } from 'react';
import {
  consumeLineOAuthCallback,
  consumeMicrosoftOAuthCallback,
  startSocialWebAuth,
} from '../services/socialWebAuth';

// --- Constants ---
const FACEBOOK_APP_ID = '1585600402556361'; // Facebook App ID

// --- Brand Icons ---

export const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
    <path
      d="M21.805 10.023h-9.8v3.955h5.62c-.48 2.52-2.62 3.955-5.62 3.955-3.33 0-6.04-2.79-6.04-6.23s2.71-6.23 6.04-6.23c1.89 0 3.13.8 3.85 1.47l2.63-2.71c-1.69-1.6-3.88-2.58-6.48-2.58-5.32 0-9.63 4.43-9.63 9.89s4.31 9.89 9.63 9.89c5.56 0 9.24-3.95 9.24-9.5 0-.64-.06-1.1-.14-1.91z"
      fill="#4285F4"
    />
    <path
      d="M3.59 7.35l3.25 2.45c.88-2.67 2.84-4.33 5.17-4.33 1.89 0 3.13.8 3.85 1.47l2.63-2.71c-1.69-1.6-3.88-2.58-6.48-2.58-3.7 0-6.94 2.17-8.42 5.7z"
      fill="#EA4335"
    />
    <path
      d="M12 21.43c2.54 0 4.69-.86 6.26-2.47l-2.9-2.4c-.87.62-1.96 1.37-3.36 1.37-2.98 0-5.14-1.92-5.62-4.5l-3.22 2.52c1.46 3.58 4.77 5.48 8.84 5.48z"
      fill="#34A853"
    />
    <path d="M6.38 13.43a6.42 6.42 0 0 1 0-3.96L3.16 6.95a10.23 10.23 0 0 0 0 9l3.22-2.52z" fill="#FBBC05" />
  </svg>
);

const MicrosoftIcon = () => (
  <svg viewBox="0 0 23 23" className="w-5 h-5" aria-hidden="true">
    <path fill="#f3f3f3" d="M0 0h23v23H0z" />
    <path fill="#f35325" d="M1 1h10v10H1z" />
    <path fill="#81bc06" d="M12 1h10v10H12z" />
    <path fill="#05a6f0" d="M1 12h10v10H1z" />
    <path fill="#ffba08" d="M12 12h10v10H12z" />
  </svg>
);

const FacebookIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true" fill="#1877F2">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

export const LineIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
    <rect width="24" height="24" rx="5.5" fill="#06C755" />
    {/* White speech bubble with the "LINE" letters cut out (Simple Icons glyph, scaled into the tile). */}
    <path
      transform="translate(4 4.6) scale(0.667)"
      fill="#fff"
      d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"
    />
  </svg>
);

interface SocialAuthProps {
  onLoginSuccess?: () => void;
  actionText?: string;
  dividerLabel?: string;
  showDivider?: boolean;
  providers?: Array<'Google' | 'Microsoft' | 'LINE' | 'Facebook'>;
  tone?: 'default' | 'light' | 'dark';
}

export function SocialAuth({
  onLoginSuccess,
  actionText = 'register',
  dividerLabel,
  showDivider = true,
  providers = ['Google', 'Microsoft', 'LINE', 'Facebook'],
  tone = 'default',
}: SocialAuthProps) {
  const { socialLogin } = useAuth();
  const [isLoading, setIsLoading] = useState<string | null>(null);

  // Initialize Facebook SDK
  useEffect(() => {
    // Load the SDK asynchronously
    (function (d, s, id) {
      const fjs = d.getElementsByTagName(s)[0];
      if (d.getElementById(id)) {
        return;
      }
      const js = d.createElement(s) as HTMLScriptElement;
      js.id = id;
      js.src = 'https://connect.facebook.net/en_US/sdk.js';
      if (fjs && fjs.parentNode) {
        fjs.parentNode.insertBefore(js, fjs);
      } else {
        d.head.appendChild(js);
      }
    })(document, 'script', 'facebook-jssdk');

    (window as any).fbAsyncInit = function () {
      (window as any).FB.init({
        appId: FACEBOOK_APP_ID,
        cookie: true,
        xfbml: true,
        version: 'v18.0',
      });
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const completeSocialCallbackIfPresent = async () => {
      try {
        const linePayload = consumeLineOAuthCallback();
        if (linePayload) {
          setIsLoading('LINE');
          await socialLogin('LINE', {
            authorizationCode: linePayload.authorizationCode,
            redirectUri: linePayload.redirectUri,
          });
          if (!cancelled && onLoginSuccess) onLoginSuccess();
          return;
        }

        const microsoftPayload = consumeMicrosoftOAuthCallback();
        if (microsoftPayload) {
          setIsLoading('Microsoft');
          await socialLogin('Microsoft', {
            authorizationCode: microsoftPayload.authorizationCode,
            redirectUri: microsoftPayload.redirectUri,
          });
          if (!cancelled && onLoginSuccess) onLoginSuccess();
        }
      } catch (err: any) {
        if (!cancelled) {
          const message = err?.message || 'Unknown error';
          const title = message.toLowerCase().includes('microsoft')
            ? 'Microsoft Login Failed'
            : 'LINE Login Failed';
          reportAuthError(title, { description: message });
        }
      } finally {
        if (!cancelled) setIsLoading(null);
      }
    };

    completeSocialCallbackIfPresent();

    return () => {
      cancelled = true;
    };
  }, [socialLogin, onLoginSuccess]);

  const handleFacebookLogin = () => {
    setIsLoading('Facebook');
    if (!(window as any).FB) {
      reportAuthError('Facebook SDK not loaded yet.');
      setIsLoading(null);
      return;
    }

    (window as any).FB.login(
      (response: any) => {
        if (response.authResponse) {
          // User authorized app
          const accessToken = response.authResponse.accessToken;
          console.log('Facebook Access Token:', accessToken);

          // Call Auth Service with token
          socialLogin('Facebook', { accessToken })
            .then(() => {
              if (onLoginSuccess) onLoginSuccess();
            })
            .catch(err => {
              reportAuthError('Login failed: ' + err.message);
            })
            .finally(() => setIsLoading(null));
        } else {
          // User cancelled or failed
          console.log('User cancelled login or did not fully authorize.');
          setIsLoading(null);
        }
      },
      { scope: 'public_profile,email' },
    );
  };

  const handleGoogleLogin = async () => {
    setIsLoading('Google');
    try {
      const payload = await startSocialWebAuth('google');
      await socialLogin('Google', {
        accessToken: payload.accessToken,
        idToken: payload.idToken,
        email: payload.email,
        name: payload.name,
      });
      if (onLoginSuccess) onLoginSuccess();
    } catch (err: any) {
      reportAuthError('Google Login Failed', { description: err?.message || 'Unknown error' });
    } finally {
      setIsLoading(null);
    }
  };

  const handleMicrosoftLogin = async () => {
    setIsLoading('Microsoft');
    try {
      const payload = await startSocialWebAuth('microsoft');
      await socialLogin('Microsoft', {
        authorizationCode: payload.authorizationCode,
        redirectUri: payload.redirectUri,
        accessToken: payload.accessToken,
        idToken: payload.idToken,
        email: payload.email,
        name: payload.name,
      });
      if (onLoginSuccess) onLoginSuccess();
    } catch (err: any) {
      if (err?.message === 'MICROSOFT_AUTH_REDIRECT') {
        return;
      }
      reportAuthError('Microsoft Login Failed', { description: err?.message || 'Unknown error' });
    } finally {
      setIsLoading(null);
    }
  };

  const handleLineLogin = async () => {
    setIsLoading('LINE');
    try {
      const payload = await startSocialWebAuth('line');
      await socialLogin('LINE', {
        authorizationCode: payload.authorizationCode,
        redirectUri: payload.redirectUri,
      });
      if (onLoginSuccess) onLoginSuccess();
    } catch (err: any) {
      if (err?.message === 'LINE_AUTH_REDIRECT') {
        return;
      }
      const message = err?.message || 'Unknown error';
      console.error('LINE Login Failed:', err);
      reportAuthError('LINE Login Failed', { description: message });
    } finally {
      setIsLoading(null);
    }
  };

  const socialButtonBase =
    tone === 'dark'
      ? 'group relative h-11 w-full overflow-hidden rounded-[13px] border !border-[#111d33] !bg-[#020817] !text-slate-300 shadow-[0_8px_18px_rgba(2,8,23,0.16)] transition-all duration-200 hover:-translate-y-0.5 hover:!border-emerald-500/40 hover:!bg-[#071326] hover:!text-white hover:shadow-[0_12px_24px_rgba(2,8,23,0.22)] disabled:opacity-60'
      : tone === 'light'
        ? 'group relative h-11 w-full overflow-hidden rounded-[13px] border !border-slate-200 !bg-white !text-slate-700 shadow-[0_8px_18px_rgba(15,118,110,0.1)] transition-all duration-200 hover:-translate-y-0.5 hover:!border-emerald-200 hover:!bg-emerald-50 hover:shadow-[0_12px_24px_rgba(15,118,110,0.14)] disabled:opacity-60 dark:!border-slate-200 dark:!bg-white dark:!text-slate-700 dark:hover:!bg-emerald-50'
        : 'group relative h-12 w-full overflow-hidden rounded-[1.1rem] border transition-all duration-200 disabled:opacity-60 ' +
          'border-slate-200 bg-white/90 text-slate-700 shadow-[0_6px_16px_rgba(15,23,42,0.05)] hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white hover:shadow-[0_10px_20px_rgba(15,23,42,0.08)] ' +
          'dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-emerald-500/40 dark:hover:bg-slate-900';

  const gridClassName =
    providers.length === 1
      ? 'grid grid-cols-1 gap-4'
      : tone === 'light' || tone === 'dark'
        ? 'grid grid-cols-2 gap-3'
        : 'grid grid-cols-2 gap-4';
  const dividerClassName =
    tone === 'light'
      ? 'bg-emerald-50/90 px-3 text-slate-400'
      : 'bg-slate-50 px-3 text-slate-400 dark:bg-slate-900/95 dark:text-slate-300';

  return (
    <div className="space-y-4 pt-2 text-center">
      {showDivider ? (
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-slate-200 dark:border-slate-700/80" />
          </div>
          <div className="relative flex justify-center text-xs font-semibold uppercase tracking-[0.12em]">
            <span className={dividerClassName}>{dividerLabel || `Or ${actionText} with`}</span>
          </div>
        </div>
      ) : null}

      <div className={gridClassName}>
        {providers.includes('Google') ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleLogin}
            className={socialButtonBase}
            disabled={!!isLoading}
          >
            <div className="absolute inset-0 bg-transparent transition-colors duration-300 group-hover:bg-slate-900/[0.02] dark:group-hover:bg-white/[0.03]" />
            <GoogleIcon />
            <span className="ml-3 text-sm font-semibold tracking-tight">Google</span>
          </Button>
        ) : null}

        {providers.includes('Microsoft') ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleMicrosoftLogin}
            className={socialButtonBase}
            disabled={!!isLoading}
          >
            <div className="absolute inset-0 bg-transparent transition-colors duration-300 group-hover:bg-slate-900/[0.02] dark:group-hover:bg-white/[0.03]" />
            <MicrosoftIcon />
            <span className="ml-3 text-sm font-semibold tracking-tight">Microsoft</span>
          </Button>
        ) : null}

        {providers.includes('LINE') ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleLineLogin}
            className={socialButtonBase}
            disabled={!!isLoading}
          >
            <div className="absolute inset-0 bg-transparent transition-colors duration-300 group-hover:bg-slate-900/[0.02] dark:group-hover:bg-white/[0.03]" />
            <LineIcon />
            <span className="ml-3 text-sm font-semibold tracking-tight">LINE</span>
          </Button>
        ) : null}

        {providers.includes('Facebook') ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleFacebookLogin}
            className={socialButtonBase}
            disabled={!!isLoading}
          >
            <div className="absolute inset-0 bg-transparent transition-colors duration-300 group-hover:bg-slate-900/[0.02] dark:group-hover:bg-white/[0.03]" />
            <FacebookIcon />
            <span className="ml-3 text-sm font-semibold tracking-tight">Facebook</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
