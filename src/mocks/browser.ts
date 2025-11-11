export async function initMSW() {
  if (typeof window === 'undefined') return;
  // Always ensure data is seeded at least once
  try {
    if (!(window as any).__mswSeeded) {
      const { seedUsers, seedLeads } = await import('./data');
      const users = seedUsers();
      seedLeads(users);
      (window as any).__mswSeeded = true;
      console.info('[MSW] data seeded');
    }
  } catch (e) {
    console.error('[MSW] failed to seed data', e);
  }

  if ((window as any).__mswReady) return;
  try {
    const { setupWorker } = await import('msw/browser');
    const { handlers } = await import('./handlers');
    const worker = setupWorker(...handlers);
    await worker.start();
    (window as any).__mswReady = true;
    console.info('[MSW] worker started');
  } catch (e) {
    // In production, the worker script may be missing; fall back silently.
    console.warn('[MSW] worker not started; falling back to local data');
  }
}