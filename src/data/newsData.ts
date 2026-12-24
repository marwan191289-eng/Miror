import { LiveMacroResponse } from '../types/market';

export async function fetchLiveMacroSnapshot(force = false): Promise<LiveMacroResponse> {
  const url = force ? '/api/live-macro?force=1' : '/api/live-macro';
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Live macro feed HTTP ${res.status}`);
  }
  return (await res.json()) as LiveMacroResponse;
}
