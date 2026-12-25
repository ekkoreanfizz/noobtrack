/** Preloaded by run.py: the app's server reads nothing outside this computer, so the tests give the same result every day. */
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const host = new URL(input instanceof Request ? input.url : String(input), 'http://localhost').hostname;
  return ['localhost', '127.0.0.1'].includes(host) ? real(input, init) : Promise.reject(new TypeError('hors ligne'));
};
