import type { Status } from './model.ts';

export const band = 'Harmonika CG';
export const bandSlug = 'harmonika-cg';
export const venue = 'Restoran Stari Grad';
export const songs = [
  { id: 'obala', title: 'Pjesma sa obale', artist: 'Jadranski trio', rhythm: 'Rumba', key: 'Am', lyrics: 'Kad se svjetla spuste do mora,\nvrati me pjesma do poznatog dvora.' },
  { id: 'valcer', title: 'Noćni valcer', artist: 'Jadranski trio', rhythm: 'Valcer', key: 'Dm', lyrics: 'U tri koraka kroz tihu noć,\nza još jedan krug muzika ima moć.' },
  { id: 'kolo', title: 'Kolo sa planine', artist: 'Tradicionalna', rhythm: 'Kolo', key: 'G', lyrics: '' },
  { id: 'more', title: 'Mirno more', artist: 'Ansambl Bura', rhythm: 'Rumba', key: 'Em', lyrics: '' },
];

export type Order = {
  id: string; title: string; source: 'Online' | 'Uživo'; status: Status; songId?: string; time: string;
};
export const signalTitles = ['Pauza', 'Pojačaj', 'Utišaj', 'Završavamo set'] as const;
export type SignalTitle = typeof signalTitles[number];
export type Signal = { id: number; title: SignalTitle; by: string };
export type DemoSnapshot = { orders: Order[]; signals: Signal[] };

export const seed: DemoSnapshot = {
  orders: [
    { id: '1', title: 'Pjesma sa obale', songId: 'obala', source: 'Online', status: 'new', time: '21:08' },
    { id: '2', title: 'Noćni valcer', songId: 'valcer', source: 'Uživo', status: 'accepted', time: '21:03' },
    { id: '3', title: 'Ponesi me', source: 'Online', status: 'new', time: '20:57' },
  ],
  signals: [{ id: 1, title: 'Pauza', by: 'Jovan' }],
};
