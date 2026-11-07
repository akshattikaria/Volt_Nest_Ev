'use client';
import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: Record<string, unknown>) => string;
      remove: (id: string) => void;
      reset: (id: string) => void;
    };
  }
}
export function Captcha({ onToken }: { onToken: (token: string) => void }) {
  const root = useRef<HTMLDivElement>(null),
    callback = useRef(onToken),
    widget = useRef<string | undefined>(undefined);
  const [loaded, setLoaded] = useState(false),
    [failed, setFailed] = useState(false);
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    callback.current = onToken;
  }, [onToken]);
  useEffect(() => {
    if (!loaded || !key || !root.current || !window.turnstile) return;
    widget.current = window.turnstile.render(root.current, {
      sitekey: key,
      theme: 'light',
      callback: (token: string) => callback.current(token),
      'expired-callback': () => callback.current(''),
      'error-callback': () => {
        callback.current('');
        setFailed(true);
      },
    });
    return () => {
      if (widget.current) window.turnstile?.remove(widget.current);
    };
  }, [loaded, key]);
  if (!key) return null;
  return (
    <div>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
      <div ref={root} />
      {failed && (
        <p role="alert" className="text-xs text-red-800">
          Security check unavailable. Refresh the page and try again.
        </p>
      )}
    </div>
  );
}
