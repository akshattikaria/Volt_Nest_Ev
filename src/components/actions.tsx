'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { Button } from './ui/button';
export async function api(path: string, data: unknown) {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? 'Request failed');
  return body;
}
export function useMutation() {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  async function run<T = unknown>(
    action: string,
    input: Record<string, unknown>,
    success = 'Saved successfully',
  ): Promise<T | undefined> {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await api('action', { action, input });
      setMessage(success);
      window.dispatchEvent(new CustomEvent('voltnest:toast', { detail: success }));
      router.refresh();
      return res.data as T;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again');
    } finally {
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    error,
    message,
    clear: () => {
      setError('');
      setMessage('');
    },
  };
}
export function Feedback({ error, message }: { error?: string; message?: string }) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="my-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-800"
        >
          {error}
        </p>
      )}
      {message && (
        <div
          role="status"
          className="my-3 flex items-start gap-2 rounded-xl border border-teal-100 bg-teal-50 p-3 text-xs leading-5 text-teal-900"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
          {message}
        </div>
      )}
    </>
  );
}
export function ActionButton({
  action,
  input,
  children,
  confirm,
  variant = 'default',
  onSuccess,
  disabled = false,
}: {
  action: string;
  input: Record<string, unknown>;
  children: React.ReactNode;
  confirm?: string;
  variant?: 'default' | 'outline' | 'danger' | 'ghost';
  onSuccess?: () => void;
  disabled?: boolean;
}) {
  const m = useMutation();
  const titleId = useId();
  const descriptionId = useId();
  const [ask, setAsk] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ask) dialog.current?.showModal();
    else dialog.current?.close();
  }, [ask]);
  async function execute() {
    const result = await m.run(action, input);
    if (result !== undefined) {
      setAsk(false);
      onSuccess?.();
    }
  }
  return (
    <div>
      <Button
        disabled={disabled || m.busy}
        variant={variant}
        onClick={() => {
          if (confirm) {
            m.clear();
            setAsk(true);
          } else void execute();
        }}
      >
        {m.busy ? <Loader2 size={15} className="animate-spin" /> : null}
        {children}
      </Button>
      <Feedback error={ask ? undefined : m.error} message={m.message} />
      <dialog
        ref={dialog}
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={() => setAsk(false)}
        onClose={() => setAsk(false)}
        className="panel fixed inset-0 m-auto w-[calc(100%-40px)] max-w-md p-6 backdrop:bg-teal-950/40"
      >
        <div className="flex justify-between">
          <h2 id={titleId} className="text-lg font-bold">
            Please confirm
          </h2>
          <button aria-label="Close confirmation" onClick={() => setAsk(false)}>
            <X size={20} />
          </button>
        </div>
        <p id={descriptionId} className="my-5 text-sm leading-6 text-stone-600">
          {confirm}
        </p>
        <Feedback error={m.error} />
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setAsk(false)}>
            Go back
          </Button>
          <Button variant={variant} disabled={disabled || m.busy} onClick={() => void execute()}>
            {m.busy ? 'Working…' : 'Confirm'}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
