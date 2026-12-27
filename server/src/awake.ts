/**
 * A free Render service sleeps after 15 minutes without a visit, and waking it shows visitors an error for a minute or more.
 * Visiting our own public address every 10 minutes counts as traffic. One service that never sleeps uses at most 744 of the
 * 750 free hours in a month. `/api/live` does not touch the database, so a sleeping Neon database stays asleep.
 */
export function keepAwake(publicUrl: string, everyMs = 10 * 60_000): () => void {
  const visit = () => fetch(`${publicUrl.replace(/\/$/, '')}/api/live`, { signal: AbortSignal.timeout(20_000) })
    .then((r) => r.text()).catch((e: unknown) => { console.error('keep awake:', e instanceof Error ? e.message : e); });
  const timer = setInterval(() => void visit(), everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
