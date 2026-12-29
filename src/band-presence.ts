import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase } from './supabase';

export type PresentMember = { user_id: string; display_name: string; avatar: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useBandPresence(bandId: string, userId?: string) {
  const [members, setMembers] = useState<PresentMember[]>([]);
  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    let active = true;
    let subscribed = false;
    let sequence = 0;
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const channel = client.channel('band-presence:' + bandId, {
      config: { private: true, presence: { key: userId } },
    });
    const update = async () => {
      const request = ++sequence;
      const ids = Object.keys(channel.presenceState()).filter((key) => uuid.test(key));
      if (!ids.length) {
        if (active) setMembers([]);
        return;
      }
      const { data, error } = await client.rpc('bandlink_present_profiles', {
        p_band: bandId, p_users: ids,
      });
      if (active && request === sequence && !error && Array.isArray(data)) {
        const profiles = data as PresentMember[];
        setMembers(profiles.sort((a, b) => a.display_name.localeCompare(b.display_name, 'sr-Latn') || a.user_id.localeCompare(b.user_id)));
      }
    };
    const track = () => {
      if (!active || !subscribed) return;
      if (web ? document.visibilityState === 'visible' : AppState.currentState === 'active') {
        void channel.track({ online: true });
      } else {
        void channel.untrack();
      }
    };
    channel.on('presence', { event: 'sync' }, () => void update()).subscribe((status) => {
      if (!active) return;
      subscribed = status === 'SUBSCRIBED';
      if (subscribed) track();
      else { sequence++; setMembers([]); }
    });
    const listener = web ? undefined : AppState.addEventListener('change', track);
    if (web) document.addEventListener('visibilitychange', track);
    return () => {
      active = false;
      listener?.remove();
      if (web) document.removeEventListener('visibilitychange', track);
      void client.removeChannel(channel);
    };
  }, [bandId, userId]);
  return members;
}
