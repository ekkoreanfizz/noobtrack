/**
 * Reading the user's bank accounts through Enable Banking (https://enablebanking.com/docs/api/reference/).
 * The page signs a pass valid a few minutes with the user's own key and sends only that pass: the key never comes here,
 * nothing is written on the disk or in the journal. Only the calls listed below exist: none of them can move money.
 */
const API = 'https://api.enablebanking.com';
/** Where the bank sends the user back. Nothing listens there: the page does not open, and its address is pasted in the app. */
export const RETURN_URL = 'https://localhost/noobtrack';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PAGES = 40;

type Json = Record<string, unknown>;
type Answer = { status: number; json: unknown };
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

class Refused extends Error {}

async function call(pass: string, method: string, path: string, body?: unknown): Promise<Json> {
  let r: Response;
  try {
    r = await fetch(API + path, { method, signal: AbortSignal.timeout(60_000), headers: { Authorization: `Bearer ${pass}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch { throw new Refused('RESEAU'); }
  const json = (await r.json().catch(() => ({}))) as Json;
  if (!r.ok) throw new Refused(/^[A-Z_]{3,60}$/.test(str(json.error)) ? str(json.error) : `HTTP_${r.status}`);
  return json;
}

/** What the app needs of an operation, and nothing else. */
export const operation = (t: Json) => {
  const amount = (t.transaction_amount ?? {}) as Json, party = (t.credit_debit_indicator === 'CRDT' ? t.debtor : t.creditor) as Json | undefined;
  return {
    status: str(t.status), side: str(t.credit_debit_indicator), amount: str(amount.amount), currency: str(amount.currency),
    date: str(t.booking_date) || str(t.transaction_date) || str(t.value_date), ref: str(t.entry_reference),
    text: (Array.isArray(t.remittance_information) ? t.remittance_information : []).filter((x) => typeof x === 'string'), party: str(party?.name),
  };
};

const ACTIONS: Record<string, (pass: string, b: Json) => Promise<unknown>> = {
  async appli(pass) { const a = await call(pass, 'GET', '/application'); return { active: a.active === true, retour: Array.isArray(a.redirect_urls) && a.redirect_urls.includes(RETURN_URL) }; },
  async banques(pass) {
    const d = await call(pass, 'GET', '/aspsps?country=FR&psu_type=personal');
    return { banques: list(d.aspsps).map((a) => ({ name: str(a.name), recent: a.beta === true, days: Math.floor(Number(a.maximum_consent_validity) / 86400) || 90 })).filter((a) => a.name) };
  },
  async demander(pass, b) {
    const until = new Date(str(b.until)), state = str(b.state);
    if (!str(b.bank) || Number.isNaN(until.getTime()) || !UUID.test(state)) throw new Refused('DEMANDE');
    const d = await call(pass, 'POST', '/auth', { access: { valid_until: until.toISOString(), balances: false, transactions: true }, aspsp: { name: str(b.bank), country: 'FR' }, state, redirect_url: RETURN_URL, psu_type: 'personal', language: 'fr' });
    // Opened by the page as a link: only Enable Banking's own site.
    if (!/^https:\/\/([a-z0-9-]+\.)*enablebanking\.com\//.test(str(d.url))) throw new Refused('ADRESSE');
    return { url: d.url };
  },
  async valider(pass, b) {
    const d = await call(pass, 'POST', '/sessions', { code: str(b.code) });
    const iban = (a: Json) => str(((a.account_id ?? {}) as Json).iban);
    return { session: str(d.session_id), until: str(((d.access ?? {}) as Json).valid_until), comptes: list(d.accounts).map((a) => ({ uid: str(a.uid), hash: str(a.identification_hash), type: str(a.cash_account_type), currency: str(a.currency), end: iban(a).slice(-4) })) };
  },
  async operations(pass, b) {
    if (!UUID.test(str(b.uid)) || !DAY.test(str(b.from))) throw new Refused('DEMANDE');
    const out: ReturnType<typeof operation>[] = [];
    let next = '';
    for (let i = 0; i < MAX_PAGES; i++) {
      const d = await call(pass, 'GET', `/accounts/${str(b.uid)}/transactions?${new URLSearchParams({ date_from: str(b.from), ...(next ? { continuation_key: next } : {}) })}`);
      out.push(...list(d.transactions).map(operation));
      next = str(d.continuation_key);
      if (!next) return { operations: out };
    }
    throw new Refused('TROP_LONG');
  },
  async couper(pass, b) { if (!UUID.test(str(b.session))) throw new Refused('DEMANDE'); await call(pass, 'DELETE', `/sessions/${str(b.session)}`); return { ok: true }; },
};

export async function handleBanks(input: unknown): Promise<Answer> {
  const b = (input ?? {}) as Json, act = Object.hasOwn(ACTIONS, str(b.action)) ? ACTIONS[str(b.action)] : null, pass = str(b.pass);
  if (!act || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(pass)) return { status: 400, json: { error: 'DEMANDE' } };
  try { return { status: 200, json: await act(pass, b) }; } catch (e) { return { status: 200, json: { error: e instanceof Refused ? e.message : 'ERREUR' } }; }
}
