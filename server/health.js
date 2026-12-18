/* A tiny self-check that answers "is my writing actually on disk?"
   It only looks at things Hearth owns. No network, no analytics. */

export function testConnection(store) {
  const started = Date.now();
  const checks = [];
  try {
    const row = store.raw.prepare('SELECT count(*) AS n FROM entries').get();
    checks.push({ name: 'database', ok: true, detail: `${row.n} entries` });
  } catch (error) {
    checks.push({ name: 'database', ok: false, detail: error.message });
  }
  try {
    store.getSetting('siteDir');
    checks.push({ name: 'settings', ok: true });
  } catch (error) {
    checks.push({ name: 'settings', ok: false, detail: error.message });
  }
  return { ok: checks.every((check) => check.ok), checks, ms: Date.now() - started };
}
