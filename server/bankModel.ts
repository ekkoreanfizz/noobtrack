/**
 * Sends the masked layout of a statement the app could not read to Aubin's Google form (answers in a private sheet).
 * Called only by the « Envoyer » button, which shows everything that leaves. No account, no address, nothing else is added.
 * Posting to a form this way is not an official Google method: a failure is told to the user.
 */
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScGZWi8eWSBpPPaL82CUh19OG_hknCMHAp5sUDcXySMmhzAUA/formResponse';
const BANK = 'entry.38083059', MODEL = 'entry.307495762';

export async function handleBankModel(input: unknown): Promise<{ status: number; json: unknown }> {
  const b = (input ?? {}) as Record<string, unknown>;
  const bank = typeof b.bank === 'string' ? b.bank.trim() : '', model = typeof b.model === 'string' ? b.model : '';
  // Only a compressed text, and not a longer one than the form takes.
  if (!bank || bank.length > 60 || model.length > 15_000 || !/^H4sI[A-Za-z0-9+/]+=*$/.test(model)) return { status: 400, json: { error: 'DEMANDE' } };
  try {
    const r = await fetch(FORM, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'Accept-Language': 'en' }, body: new URLSearchParams({ [BANK]: bank, [MODEL]: model }) });
    // A form that is closed or asks to sign in also answers 200, on another page.
    return { status: 200, json: { ok: r.ok && /has been recorded/i.test(await r.text()) } };
  } catch { return { status: 200, json: { ok: false } }; }
}
