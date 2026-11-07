import { advertisingConfiguration } from '@/lib/config';
export const dynamic = 'force-dynamic';
export function GET() {
  const config = advertisingConfiguration();
  if (!config.enabled) return new Response('Not found', { status: 404 });
  return new Response(
    `google.com, ${config.publisher.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
}
