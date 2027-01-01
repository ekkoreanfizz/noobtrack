"""Lance tous les tests d'écran, sans Internet, et s'arrête en erreur si l'un d'eux échoue. Avant chaque sortie (release.yml).
Usage : python3 tests/e2e/run.py [--jobs N] [--part 1/3] [nom…]   ex. python3 tests/e2e/run.py chere v17
Démarre lui-même l'appli (port 5173 : à libérer avant). Un test en échec est relancé une fois, seul : s'il passe alors, il est
signalé « instable ». Un test échoue s'il s'arrête en erreur, écrit une ligne KO, ou ne vérifie rien (aucune ligne OK)."""
import concurrent.futures as cf, os, re, shutil, signal, subprocess, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = os.path.join(HERE, 'out')
URL = 'http://localhost:5173/'; LIMIT = 240
SOLO = {'banques_ui', 'coffre_ui', 'maj_ui'}  # their own server, on the same port

# The texts checked name December 2026: every test believes it is that day, for Python and in the pages. TEST_DATE tries another one.
DAY = os.environ.get('TEST_DATE', '2026-12-25T17:00:00+00:00')
SHIFTED = """(s=>{const R=Date;globalThis.Date=new Proxy(R,{construct:(t,a,n)=>Reflect.construct(t,a.length?a:[R.now()+s],n),apply:()=>new R(R.now()+s).toString(),
get:(t,k)=>k==='now'?()=>R.now()+s:Reflect.get(t,k)})})(%d)"""

def same_day():
    import datetime as d
    from playwright.sync_api import Browser
    real, date, shift = d.datetime, d.date, d.datetime.fromisoformat(DAY) - d.datetime.now(d.timezone.utc)
    class Datetime(real):
        @classmethod
        def now(cls, tz=None): return real.now(tz) + shift
        @classmethod
        def today(cls): return real.now() + shift
    class Date(date):
        @classmethod
        def today(cls): return (real.now() + shift).date()
    d.datetime, d.date = Datetime, Date
    script = SHIFTED % round(shift.total_seconds() * 1000)
    page, context = Browser.new_page, Browser.new_context
    def new_page(self, **k): p = page(self, **k); p.add_init_script(script); return p
    def new_context(self, **k): c = context(self, **k); c.add_init_script(script); return c
    Browser.new_page, Browser.new_context = new_page, new_context

def safe_reload():
    """A test that writes its data then reloads the page: the app, still open, could save its own data over them while it closes. Closed first, then the data."""
    from playwright.sync_api import Page
    evaluate, reload, wrote = Page.evaluate, Page.reload, {}
    # The copy is made in the same breath as the writing: a save of the app cannot come in between.
    copied = "([code,a])=>{const f=(0,eval)(code),r=typeof f==='function'?f(a):f;window.__kept=JSON.stringify(localStorage);return r}"
    def noted(self, expression, arg=None):
        if not re.search(r'localStorage\.(setItem|clear|removeItem)\(', expression): return evaluate(self, expression, arg)
        r = evaluate(self, copied, [expression, arg]); wrote[self] = time.monotonic(); return r
    def closed(self, **k):
        if time.monotonic() - wrote.pop(self, -9) > 0.5: return reload(self, **k)
        at, kept = self.url, evaluate(self, 'window.__kept')
        self.goto(URL + 'icons/icon-16.png'); evaluate(self, '(v)=>{localStorage.clear();for(const [k,x] of Object.entries(JSON.parse(v)))localStorage.setItem(k,x)}', kept); return self.goto(at, **k)
    Page.evaluate, Page.reload = noted, closed

def one(name):
    """Runs a single test in this process, in a browser that only knows this computer: what a site answers must not change a result."""
    import runpy
    from playwright.sync_api import BrowserType
    if name not in SOLO: same_day(); safe_reload()
    launch = BrowserType.launch
    def offline(self, **k): return launch(self, **{**k, 'args': [*(k.get('args') or []), '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost']})
    BrowserType.launch = offline
    sys.path.insert(0, HERE); sys.argv = [f'{name}.py']; runpy.run_path(os.path.join(HERE, f'{name}.py'), run_name='__main__')

def test(name):
    t = time.time()
    # In a group of its own: a test stopped for being too long takes its browser with it.
    p = subprocess.Popen([sys.executable, __file__, '--un', name], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
    try: text, code = p.communicate(timeout=LIMIT)[0], p.returncode
    except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); text, code = f'{p.communicate()[0]}\nplus de {LIMIT} s', 1
    good = code == 0 and not re.search(r'^\s*KO\b', text, re.M) and re.search(r'^\s*OK\b', text, re.M)
    return name, bool(good), text, time.time() - t

def serve():
    # Without a network for its own readings either: a refused call answers at once, as on a computer that is offline.
    env = {k: v for k, v in os.environ.items() if k != 'NODE_USE_ENV_PROXY'}; env['NODE_OPTIONS'] = f'--import={os.path.join(HERE, "hors_ligne.mjs")}'
    p = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(150):
        if p.poll() is not None: raise SystemExit('L’appli ne démarre pas : le port 5173 est-il libre ?')
        try: urllib.request.urlopen(URL, timeout=2).read(); return p
        except OSError: time.sleep(0.2)
    p.terminate(); raise SystemExit('L’appli ne répond pas.')

def build_vault():
    shutil.rmtree('/tmp/coffre', ignore_errors=True)
    for c in (['node', 'scripts/copy-ocr.mjs'], ['npx', 'vite', 'build', '--logLevel', 'error'], ['npx', 'esbuild', 'server/standalone.ts', '--bundle', '--platform=node', '--format=cjs', '--outfile=/tmp/coffre/serveur.cjs', '--log-level=error']): subprocess.run(c, cwd=ROOT, check=True)
    shutil.copytree(os.path.join(ROOT, 'dist'), '/tmp/coffre/dist')

def main(args):
    part, parts = map(int, args.pop(args.index('--part') + 1).split('/')) if '--part' in args else (1, 1)
    jobs = int(args.pop(args.index('--jobs') + 1)) if '--jobs' in args else max(1, (os.cpu_count() or 2) // 2)  # a browser without a graphics card takes more than a core, and slow screens fail
    wanted = [a if a.endswith('_ui') else f'{a}_ui' for a in args if a not in ('--jobs', '--part')]
    every = sorted(f[:-3] for f in os.listdir(HERE) if f.endswith('_ui.py')); unknown = set(wanted) - set(every)
    if unknown: raise SystemExit(f'Tests inconnus : {", ".join(sorted(unknown))}')
    names = (wanted or every)[part - 1::parts]; os.makedirs(OUT, exist_ok=True); bad = []; shaky = []
    def show(r, again=False):
        name, good, text, s = r; print(f'{"OK" if good else "KO"}  {name}  {s:.0f} s{" (2e essai)" if again else ""}', flush=True)
        with open(os.path.join(OUT, f'{name}.log'), 'a' if again else 'w') as f: f.write(text)
        if not good: print('\n'.join('      ' + l for l in text.strip().splitlines() if again or re.match(r'\s*KO\b', l))[-3000:], flush=True)
        return good
    normal = [n for n in names if n not in SOLO]
    if normal:
        srv = serve()
        try:
            with cf.ThreadPoolExecutor(jobs) as ex: first = [n for n, r in [(r[0], show(r)) for r in ex.map(test, normal)] if not r]
            for n in first: (shaky if show(test(n), True) else bad).append(n)
        finally: srv.terminate(); srv.wait()
    if SOLO & set(names):
        build_vault()
        for n in sorted(SOLO & set(names)):
            if not show(test(n)): (shaky if show(test(n), True) else bad).append(n)
    if shaky: print(f'Instables (passés au 2e essai) : {", ".join(shaky)}')
    print(f'{len(names) - len(bad)} tests d’écran sur {len(names)} passent' + (f' ; en échec : {", ".join(bad)}' if bad else '')); sys.exit(1 if bad else 0)

if __name__ == '__main__':
    if sys.argv[1:2] == ['--un']: one(sys.argv[2])
    else: main(sys.argv[1:])
