/**
 * One window at a time holds the data: two of them would each write their own version over the other's. The window
 * opened last takes over; the other saves, then goes back to the lock screen.
 */
const LOCK = 'noobitracker-ouvert';
const forever = () => new Promise<never>(() => {});

/** `leave`: another window asks for its turn (save first). `lost`: it did not wait, nothing may be written any more. */
export async function takeWindow(leave: () => void, lost: () => void): Promise<void> {
  if (!navigator.locks) return;
  const bus = new BroadcastChannel(LOCK);
  bus.postMessage('cede');
  const got = await new Promise<boolean>((done) => {
    const ctl = new AbortController(), t = window.setTimeout(() => ctl.abort(), 3000);
    let mine = false;
    navigator.locks.request(LOCK, { signal: ctl.signal }, () => { mine = true; window.clearTimeout(t); done(true); return forever(); }).catch(() => (mine ? lost() : done(false)));
  });
  if (!got) await new Promise<void>((done) => { navigator.locks.request(LOCK, { steal: true }, () => { done(); return forever(); }).catch(lost); });
  bus.addEventListener('message', leave);
}
