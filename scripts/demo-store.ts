import { bandSlug, seed, signalTitles, songs } from '../packages/domain/demo.ts';
import type { DemoSnapshot, Order, SignalTitle } from '../packages/domain/demo.ts';
import { nextStatuses, normalizeSearch, validateTitle } from '../packages/domain/model.ts';

const minute = 60_000;
const orderLimit = 5;
const localTime = new Intl.DateTimeFormat('sr-Latn-ME', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Podgorica',
});

export function createDemoStore(now = Date.now) {
  let state: DemoSnapshot = seed;
  let sequence = 0;
  let recent: number[] = [];

  return {
    snapshot: () => state,
    submit(slug: unknown, value: unknown) {
      if (slug !== bandSlug) return { status: 404 };
      const title = typeof value === 'string' ? validateTitle(value) : null;
      if (!title) return { status: 400 };

      const timestamp = now();
      recent = recent.filter((sentAt) => sentAt > timestamp - minute);
      if (recent.length >= orderLimit) return { status: 429 };
      recent.push(timestamp);

      const song = songs.find((item) => normalizeSearch(item.title) === normalizeSearch(title));
      const order: Order = {
        id: `demo-${++sequence}`, title, songId: song?.id,
        source: 'Online', status: 'new', time: localTime.format(timestamp),
      };
      state = { ...state, orders: [order, ...state.orders] };
      return { status: 201 };
    },
    changeStatus(id: unknown, status: unknown) {
      const order = state.orders.find((item) => item.id === id);
      const next = order && nextStatuses(order.status).find((item) => item === status);
      if (!next) return false;

      state = { ...state, orders: state.orders.map((item) => item === order ? { ...item, status: next } : item) };
      return true;
    },
    sendSignal(value: unknown) {
      const title = signalTitles.find((item): item is SignalTitle => item === value);
      if (!title) return false;

      state = { ...state, signals: [{ id: (state.signals[0]?.id ?? 0) + 1, title, by: 'Marko' }, ...state.signals] };
      return true;
    },
  };
}
