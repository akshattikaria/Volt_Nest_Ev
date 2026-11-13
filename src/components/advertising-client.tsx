'use client';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui/button';
type TCData = {
  cmpStatus?: string;
  eventStatus?: string;
  gdprApplies?: boolean;
  vendor?: { consents?: Record<string, boolean> };
  purpose?: { consents?: Record<string, boolean> };
};
declare global {
  interface Window {
    adsbygoogle?: { push: (v: object) => void; requestNonPersonalizedAds?: number };
    __tcfapi?: (
      command: string,
      version: number,
      callback: (data: TCData, success: boolean) => void,
    ) => void;
  }
}
/** Independent opt-in does not replace the publisher's certified CMP. Both gates must pass. */
export function AdSlot({
  publisher,
  slot,
  allowed,
}: {
  publisher: string;
  slot: string;
  allowed: boolean;
}) {
  const [consented, setConsented] = useState(false);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const readConsent = () => {
    window.__tcfapi?.('addEventListener', 2, (data, success) => {
      if (!mounted.current || !success || data.cmpStatus !== 'loaded') return;
      const settled = ['tcloaded', 'useractioncomplete'].includes(data.eventStatus ?? '');
      const permitted =
        data.gdprApplies === false ||
        (data.vendor?.consents?.['755'] === true && data.purpose?.consents?.['1'] === true);
      setConsented(settled && permitted);
    });
  };
  function requestAd() {
    if (!consented || requested.current) return;
    try {
      const ads = (window.adsbygoogle ??= [] as unknown as NonNullable<Window['adsbygoogle']>);
      ads.requestNonPersonalizedAds = 1;
      ads.push({});
      requested.current = true;
    } catch {
      setFailed(true);
    }
  }
  if (!allowed || failed) return null;
  return (
    <>
      <Script
        id="voltnest-cmp"
        src={`https://fundingchoicesmessages.google.com/i/${publisher.replace('ca-', '')}?ers=1`}
        strategy="afterInteractive"
        onReady={readConsent}
        onError={() => setFailed(true)}
      />
      {consented && (
        <aside className="page !py-4" aria-label="Advertisement">
          <p className="mb-2 text-center text-[10px] uppercase tracking-widest text-stone-400">
            Advertisement
          </p>
          <div className="min-h-[100px] overflow-hidden rounded-xl bg-stone-50 md:min-h-[120px]">
            <ins
              className="adsbygoogle block"
              data-ad-client={publisher}
              data-ad-slot={slot}
              data-ad-format="horizontal"
              data-full-width-responsive="true"
            />
          </div>
          <Script
            id="voltnest-adsense"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher}`}
            crossOrigin="anonymous"
            strategy="afterInteractive"
            onReady={requestAd}
            onError={() => setFailed(true)}
          />
        </aside>
      )}
    </>
  );
}
export function AdvertisingPreferences({ allowed }: { allowed: boolean }) {
  const [open, setOpen] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function choose(consent: boolean) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/ad-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent }),
      });
      if (!r.ok) throw new Error('Could not save your preference. Please retry.');
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="page !py-3 text-xs">
      <button
        className="underline text-teal-800"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        Advertising privacy choices
      </button>
      {open && (
        <section className="panel mt-3 max-w-xl p-5" aria-label="Advertising privacy choices">
          <h2 className="text-base font-semibold">Your choice stays yours.</h2>
          <p className="my-3 leading-6 muted">
            Optional Google advertising may use cookies for frequency limits and reporting. You can
            use VoltNest without it. Allowing advertising opens Google’s consent controls; ads also
            require that consent. Your current choice: {allowed ? 'allowed' : 'not allowed'}.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => void choose(false)} variant="outline">
              Reject / withdraw
            </Button>
            <Button disabled={busy} onClick={() => void choose(true)}>
              Allow advertising controls
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-red-700">
              {error}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
