import { DemoResources, type DemoResourcePolicy } from '../src/lib/server/demo-resources';

const root = process.argv[2];
const policy = JSON.parse(process.argv[3]) as DemoResourcePolicy;
process.on('message', () => {
  try {
    const allocation = new DemoResources(root, policy).allocate('same-source');
    process.send?.({ ok: true, id: allocation.id });
  } catch (error) {
    process.send?.({ ok: false, error: (error as Error).message });
  } finally {
    process.disconnect();
  }
});
process.send?.({ ready: true });
