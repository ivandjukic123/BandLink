import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { MusicNotesIcon } from '@phosphor-icons/react/dist/csr/MusicNotes';
import { PaperPlaneTiltIcon } from '@phosphor-icons/react/dist/csr/PaperPlaneTilt';
import { CreditCardIcon } from '@phosphor-icons/react/dist/csr/CreditCard';
import { HandCoinsIcon } from '@phosphor-icons/react/dist/csr/HandCoins';
import { band } from '../../../packages/domain/demo.ts';
import { validateTitle } from '../../../packages/domain/model.ts';
import './styles.css';
import { connectedGuest, getOrderStatus, getShow, localPreview, sendOrder, slug, type GuestStatus, type Show } from './api';

const demo: Show = { name: band, active: true };
const receiptKey = `bandlink:guest-receipt:${slug ?? ''}`;
type TipChoice = 'card' | 'direct';
type Receipt = { title: string; token?: string; performanceId?: string | null; directTip?: boolean };
const labels = { new: 'Na čekanju', accepted: 'Potvrđena', rejected: 'Odbijena', expired: 'Status više nije dostupan' };

function parseReceipts(raw: string | null): Receipt[] {
  try {
    const value = JSON.parse(raw ?? 'null');
    return (Array.isArray(value) ? value : [value]).filter((row) =>
      typeof row?.title === 'string' && typeof row?.token === 'string' && /^[0-9a-f-]{36}$/i.test(row.token));
  } catch { return []; }
}

function readReceipts(): Receipt[] {
  try {
    return parseReceipts(localStorage.getItem(receiptKey) ?? sessionStorage.getItem(receiptKey));
  } catch { return []; }
}

function currentReceipts(rows: Receipt[], performanceId: Show['performanceId']) {
  return performanceId ? rows.filter((row) => row.performanceId === performanceId) : rows;
}

function Guest() {
  const [show, setShow] = useState<Show | null>(connectedGuest ? null : demo);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [tip, setTip] = useState<TipChoice | null>(null);
  const [receipts, setReceipts] = useState(readReceipts);
  const [sent, setSent] = useState<Receipt | null>(null);
  const [statuses, setStatuses] = useState<Record<string, GuestStatus | 'expired'>>({});
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const performanceId = show?.performanceId;
  const visibleReceipts = show ? currentReceipts(receipts, performanceId) : [];

  useEffect(() => {
    if (!connectedGuest) return;
    if (!slug) {
      setError('Otvori trajni link benda sa QR koda.');
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const bandSlug = slug;
    async function checkShow(initial = false) {
      try {
        const result = await getShow(bandSlug, controller.signal);
        if (!controller.signal.aborted) setShow(result);
      } catch (failure) {
        if (initial && !controller.signal.aborted && failure instanceof Error) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(checkShow, 12000);
      }
    }
    void checkShow(true);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [retry]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === receiptKey) setReceipts(parseReceipts(event.newValue));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    setTip(null);
    setSent((current) => current && performanceId && current.performanceId !== performanceId ? null : current);
    if (!performanceId) return;
    setReceipts((previous) => previous.every((row) => row.performanceId === performanceId) ? previous : currentReceipts(previous, performanceId));
    try {
      const raw = localStorage.getItem(receiptKey);
      const current = currentReceipts(parseReceipts(raw ?? sessionStorage.getItem(receiptKey)), performanceId);
      if (current.length || raw) localStorage.setItem(receiptKey, JSON.stringify(current));
      sessionStorage.removeItem(receiptKey);
    } catch { /* The open page can still show its receipts. */ }
  }, [performanceId]);

  useEffect(() => {
    const tokens = currentReceipts(receipts, performanceId)
      .flatMap((row) => row.token ? [row.token] : []);
    if (!tokens.length) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const results = await Promise.allSettled(tokens.map((token) => getOrderStatus(token, controller.signal)));
      if (controller.signal.aborted) return;
      const updates: Record<string, GuestStatus | 'expired'> = {};
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') updates[tokens[index]] = result.value ?? 'expired';
      });
      setStatuses((previous) => ({ ...previous, ...updates }));
      if (tokens.some((token) => updates[token] !== 'rejected' && updates[token] !== 'expired')) {
        timer = setTimeout(poll, 3000);
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [receipts, performanceId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = validateTitle(title);
    if (!clean) {
      setError('Unesi naziv pjesme do 120 znakova.');
      return;
    }
    if (!show?.active || busy || tip !== 'direct') return;
    setError('');
    setBusy(true);

    try {
      let token: string | undefined;
      if (connectedGuest && slug) {
        const { status, receipt } = await sendOrder(slug, clean, show.performanceId);
        if (status === 429) throw new Error('Sačekaj malo prije sljedeće narudžbe.');
        if (status === 409) {
          setShow({ ...show, active: false });
          throw new Error('Nastup više ne prima narudžbe.');
        }
        if (status < 200 || status >= 300) throw new Error('Slanje nije uspjelo. Pokušaj ponovo.');
        token = receipt;
      }
      const next = { title: clean, token, performanceId, directTip: true };
      if (token) {
        try {
          const history = [...currentReceipts(readReceipts(), performanceId), next];
          localStorage.setItem(receiptKey, JSON.stringify(history));
          setReceipts(history);
        } catch { setReceipts((previous) => [...currentReceipts(previous, performanceId), next]); }
      } else setReceipts((previous) => [...currentReceipts(previous, performanceId), next]);
      setSent(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Slanje nije uspjelo.');
    } finally {
      setBusy(false);
    }
  }

  return <main>
    <div className="brand"><span className="mark" aria-hidden="true"><MusicNotesIcon weight="fill" size={23} /></span> BandLink</div>
    <section className="ticket" aria-labelledby="title">
      <div className="band">{show?.name ?? 'BandLink'}</div>
      <h1 id="title">{sent ? (connectedGuest ? 'Narudžba poslata' : 'Demo narudžba') : 'Naruči pjesmu'}</h1>
      {sent ? <div role="status">
        <p>{connectedGuest ? 'Bend je primio tvoj zahtjev za' : 'U demonstraciji je prihvaćen unos za'} <strong>{sent.title}</strong>.</p>
        {sent.directTip && <p>Bakšiš možeš dati direktno muzičaru.</p>}
        <button type="button" onClick={() => {
          setSent(null); setTitle(''); setTip(null);
        }}>Naruči još jednu</button>
      </div> : show?.active ? <>
        <p>Unesi naziv pjesme koju želiš da čuješ.</p>
        <form onSubmit={submit}>
          <label htmlFor="song">Naziv pjesme</label>
          <input id="song" name="song" value={title} onChange={(event) => setTitle(event.target.value)}
            maxLength={120} placeholder="Npr. Noćni valcer" required aria-describedby={error ? 'error' : undefined} />
          <fieldset className="tip-options" disabled={busy}>
            <legend>Bakšiš <span>(obavezno)</span></legend>
            <div className="tip-choices">
              <button type="button" aria-pressed={tip === 'card'} onClick={() => setTip(tip === 'card' ? null : 'card')}>
                <CreditCardIcon aria-hidden="true" size={22} /> Plati karticom
              </button>
              <button type="button" aria-pressed={tip === 'direct'} onClick={() => setTip(tip === 'direct' ? null : 'direct')}>
                <HandCoinsIcon aria-hidden="true" size={22} /> Direktno muzičaru
              </button>
            </div>
            <div role="status">
              {tip === 'card' && <p>Kartično plaćanje trenutno nije dostupno. Za slanje narudžbe izaberi „Direktno muzičaru“.</p>}
              {tip === 'direct' && <p>Bakšiš predaj lično muzičaru.</p>}
            </div>
          </fieldset>
          <button type="submit" disabled={busy || tip !== 'direct'}><PaperPlaneTiltIcon aria-hidden="true" size={19} />
            {busy ? 'Slanje…' : 'Pošalji narudžbu'}
          </button>
        </form>
      </> : !error && <p role="status">{show ? 'Bend trenutno nema aktivan nastup.' : 'Provjeravamo nastup…'}</p>}
      {error && <p id="error" role="alert" className="error">{error}</p>}
      {connectedGuest && slug && !show?.active && (show || error) && <button type="button" onClick={() => {
        setError('');
        setShow(null);
        setRetry((value) => value + 1);
      }}>Provjeri nastup</button>}
      {!!visibleReceipts.length && <section className="guest-orders" aria-labelledby="guest-orders-title">
        <h2 id="guest-orders-title">Moje narudžbe</h2>
        <ul aria-live="polite">
          {visibleReceipts.map((receipt, index) => {
            const status = statuses[receipt.token ?? ''] ?? 'new';
            return <li key={receipt.token ?? index}>
              <strong>{receipt.title}{receipt.directTip && <small>Bakšiš direktno muzičaru</small>}</strong>
              <span className={`order-status order-status--${status}`}>{labels[status]}</span>
            </li>;
          })}
        </ul>
      </section>}
      {localPreview && <p className="demo-note">Demonstracija · zahtjev se pojavljuje u aplikaciji benda na ovom računaru.</p>}
      {!connectedGuest && <p className="demo-note">Demonstracija · zahtjev se ne šalje bendu.</p>}
    </section>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Guest />);
