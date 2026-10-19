'use client';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page py-24 text-center">
      <h1 className="section-title">A small detour.</h1>
      <p className="my-4 muted">We couldn’t load this page. Please try again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
