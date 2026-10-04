export function summarize(samples) {
  if (!Array.isArray(samples) || samples.length > 200) throw new Error('Bounded sample array required.');
  const counts = { succeeded: 0, failed: 0, timeout: 0, cancelled: 0 }; const durations = [];
  for (const item of samples) {
    if (!item || !Object.hasOwn(counts, item.status) || !Number.isFinite(item.durationMs) || item.durationMs < 0) throw new Error('Invalid duration/status.');
    counts[item.status]++;
    if (item.status === 'succeeded') durations.push(item.durationMs);
  }
  durations.sort((a, b) => a - b);
  const percentile = p => durations.length ? durations[Math.ceil(p * durations.length) - 1] : null;
  return { total: samples.length, counts, errorRate: samples.length ? (counts.failed + counts.timeout) / samples.length : 0, p50: percentile(0.5), p95: percentile(0.95), algorithm: 'nearest-rank; successes only' };
}
