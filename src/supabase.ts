import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

export const localPreview = typeof document !== 'undefined'
  && !!document.querySelector('meta[name="bandlink-local-demo"]');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key && !localPreview ? createClient(url, key, {
  auth: {
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
}) : null;

export async function googleEnabled() {
  const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! } });
  if (!response.ok) throw new Error('Auth settings unavailable');
  const settings = await response.json();
  return settings.external?.google === true;
}

export function bandGuestUrl(slug: string) {
  const base = process.env.EXPO_PUBLIC_GUEST_SITE_URL;
  if (!base) return null;
  try {
    const url = new URL(`/b/${encodeURIComponent(slug)}`, base);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
