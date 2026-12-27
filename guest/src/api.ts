import { bandSlug } from '../../../packages/domain/demo.ts';

export type Show = { name: string; active: boolean; performanceId?: string | null };
export const localPreview = !!document.querySelector('meta[name="bandlink-local-demo"]');
const legacyEndpoint = import.meta.env.VITE_GUEST_API_URL?.replace(/\/$/, '');
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const isSupabase = !localPreview && !!supabaseUrl && !!publishableKey;
const endpoint = localPreview ? '/api/demo/guest' : legacyEndpoint;
export const connectedGuest = isSupabase || !!endpoint;
export const slug = /^\/b\/([a-z0-9-]+)\/?$/.exec(window.location.pathname)?.[1]
  ?? (localPreview && window.location.pathname === '/' ? bandSlug : undefined);

function rpc(name: string, body: object, signal?: AbortSignal) {
  return fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: publishableKey! },
    body: JSON.stringify(body), signal,
  });
}

export async function getShow(slug: string, signal: AbortSignal): Promise<Show> {
  const response = isSupabase
    ? await rpc('bandlink_guest_info', { p_slug: slug }, signal)
    : await fetch(`${endpoint}?band=${encodeURIComponent(slug)}`, { signal });
  if (response.status === 404) throw new Error('Bend nije pronađen.');
  if (!response.ok) throw new Error('Nastup se trenutno ne može učitati.');
  const data: Show | null = await response.json();
  if (!data) throw new Error('Bend nije pronađen.');
  return data;
}

export async function sendOrder(slug: string, title: string, performanceId: Show['performanceId']) {
  if (isSupabase && !performanceId) return { status: 409 };
  const response = isSupabase
    ? await rpc('bandlink_submit_tracked_request', { p_slug: slug, p_title: title, p_performance: performanceId })
    : await fetch(endpoint!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ band: slug, title }),
    });
  const receipt: string | undefined = isSupabase && response.ok ? await response.json() : undefined;
  return { status: response.status, receipt };
}

export type GuestStatus = 'new' | 'accepted' | 'rejected';

export async function getOrderStatus(receipt: string, signal: AbortSignal): Promise<GuestStatus | null> {
  const response = await rpc('bandlink_guest_request_status', { p_receipt: receipt }, signal);
  if (!response.ok) throw new Error('Status nije dostupan.');
  return response.json();
}
