import { DemoStore } from '../src/lib/server/demo-store';
const store = new DemoStore(process.argv[2]);
process.on('message', () => {
  try {
    store.mutate(
      { id: 'worker-' + process.pid, name: 'Driver', email: 'test@demo.invalid', role: 'driver' },
      'hold',
      { listingId: 'nest-bandra', start: process.argv[3] },
      Date.parse('2030-01-01'),
    );
    process.send?.({ ok: true });
  } catch (e) {
    process.send?.({ ok: false, error: (e as Error).message });
  } finally {
    store.close();
    process.disconnect();
  }
});
process.send?.({ ready: true });
