'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
/** Visual toast complements the inline, screen-reader-announced form feedback. */
export function Toast() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listen = (e: Event) => {
      setMessage((e as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(''), 4500);
    };
    window.addEventListener('voltnest:toast', listen);
    return () => {
      window.removeEventListener('voltnest:toast', listen);
      clearTimeout(timer);
    };
  }, []);
  if (!message) return null;
  return (
    <div
      aria-hidden="true"
      className="no-print fixed bottom-24 right-5 z-[1100] flex max-w-[calc(100%-40px)] items-center gap-3 rounded-xl border border-teal-100 bg-white px-5 py-4 text-xs text-teal-900 shadow-xl md:bottom-6"
    >
      <CheckCircle2 size={18} className="shrink-0" />
      {message}
      <button tabIndex={-1} onClick={() => setMessage('')} className="ml-2 p-1">
        <X size={14} />
      </button>
    </div>
  );
}
