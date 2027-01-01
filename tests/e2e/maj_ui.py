"""Mise à jour, du vrai serveur jusqu'au redémarrage : code de la version, GitHub piraté, barre d'avancée, connexion coupée, fichier contrôlé et remplacé, page rechargée.
GitHub est joué ici, et Windows par un petit script (le nouveau « Noobtrack.exe » est un script qui lance le serveur en version 9.9.9).
Usage : python3 tests/e2e/run.py maj (prépare /tmp/coffre), ou seul une fois /tmp/coffre prêt."""
import hashlib, json, os, subprocess, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'tests/e2e/out'); os.makedirs(OUT, exist_ok=True)
URL = 'http://localhost:5173/'; HUB = 5191; DIR = tempfile.mkdtemp(prefix='maj-'); PASS = 'cheval lampe orange'
ko = 0
def ok(name, cond, more=''):
    global ko
    print('OK' if cond else 'KO', name, '' if cond else more); ko += not cond
def bundle(version, to): subprocess.run(['npx', 'esbuild', 'server/standalone.ts', '--bundle', '--platform=node', '--format=cjs', f'--outfile=/tmp/coffre/{to}', '--log-level=error', f'--define:__APP_VERSION__="{version}"'], cwd=ROOT, check=True)
here = json.load(open(f'{ROOT}/package.json'))['version']; bundle(here, 'avant.cjs'); bundle('9.9.9', 'apres.cjs')

NEW = b'#!/bin/sh\nshift\necho $$ > ' + f'{DIR}/pid'.encode() + b'\nexec node /tmp/coffre/apres.cjs "$@"\nexit\n' + b'#' * 6_000_000
EVIL = NEW.replace(b'#' * 50, b'pirate' * 8 + b'##', 1)  # another .exe, published with its own fingerprint
letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
def code(exe):
    n = int(hashlib.sha256(exe).hexdigest()[:20], 16); s = ''.join(letters[n >> 5 * (15 - i) & 31] for i in range(16)); return '-'.join(s[i:i + 4] for i in range(0, 16, 4))
mode = 'pirate'; served = 0
class Hub(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        global served
        if self.path == '/latest':
            sha = hashlib.sha256(EVIL if mode == 'pirate' else NEW).hexdigest()
            b = json.dumps({'tag_name': 'v9.9.9', 'body': f'- Nouveauté A\n- Code de la version : {code(EVIL)}\n\nSHA-256 : {sha}', 'assets': [{'name': 'Noobtrack.exe', 'size': len(NEW), 'browser_download_url': f'http://localhost:{HUB}/exe'}]}).encode()
            self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        served += 1; data = EVIL if mode in ('pirate', 'faux') else NEW
        self.send_response(200); self.send_header('Content-Length', str(len(NEW))); self.end_headers()
        step = len(NEW) // 20
        for i in range(0, len(NEW), step):
            if mode == 'coupe' and i > len(NEW) * .4: self.connection.close(); return
            try: self.wfile.write(data[i:i + step])
            except OSError: return  # the app hung up
            time.sleep(0.02 if mode == 'faux' else 0.2)
hub = ThreadingHTTPServer(('127.0.0.1', HUB), Hub); hub.daemon_threads = True; threading.Thread(target=hub.serve_forever, daemon=True).start()

# Plays Windows and the packaged .exe for the old version.
exe = f'{DIR}/Noobtrack.exe'; open(exe, 'w').write('ancien')
open(f'{DIR}/windows.cjs', 'w').write(f"""const cp=require('node:child_process'),fs=require('node:fs'),http=require('node:http'),https=require('node:https');
Object.defineProperty(process,'platform',{{value:'win32'}});process.pkg={{}};process.execPath={json.dumps(exe)};
https.get=(u,o,cb)=>http.get(String(u).startsWith('https://api.github.com')?'http://127.0.0.1:{HUB}/latest':String(u).replace('localhost','127.0.0.1'),o,cb);
const spawn=cp.spawn;cp.spawn=(c,...a)=>{{if(c===process.execPath)fs.chmodSync(c,0o755);return spawn(c,...a)}};""")
env = {k: v for k, v in os.environ.items() if k not in ('NODE_USE_ENV_PROXY', 'NODE_OPTIONS')}
srv = subprocess.Popen(['node', '-r', f'{DIR}/windows.cjs', '/tmp/coffre/avant.cjs', '--no-open'], cwd=DIR, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: urllib.request.urlopen(URL + 'api/donnees', timeout=1); break
        except Exception: time.sleep(0.1)
    else: raise SystemExit('serveur muet')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1440, 'height': 900}); pg.set_default_timeout(15000)
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)[:200]))
        pg.goto(URL)
        pg.get_by_label('Mot de passe', exact=True).fill(PASS); pg.get_by_label('Encore une fois').fill(PASS); pg.get_by_role('button', name='Continuer').click()
        pg.get_by_label('Je l’ai notée ailleurs').check(); pg.get_by_role('button', name='Protéger mes données').click()
        pg.get_by_role('button', name='Commencer').click()
        bar = pg.get_by_role('progressbar', name='Avancée de la mise à jour')
        # Every text the bar shows, in order.
        pg.evaluate("window.__vu=[];setInterval(()=>{const e=document.querySelector('[aria-label=\"Avancée de la mise à jour\"]');const t=e&&e.getAttribute('aria-valuetext');if(t&&__vu.at(-1)!==t)__vu.push(t)},20)")
        def until(js, s=30):  # wait_for_function is refused by the app's own security rule
            for _ in range(s * 20):
                try:
                    if pg.evaluate(js): return
                except Exception: pass  # the page is reloading
                time.sleep(0.05)
            raise SystemExit(f'KO attendu : {js}')
        seen = lambda: [int(t.split('\u00a0')[0]) for t in pg.evaluate('__vu') if '%' in t]
        install, again, box = pg.get_by_role('button', name='Installer', exact=True), pg.get_by_role('button', name='Réessayer', exact=True), pg.get_by_label('Code de la version 9.9.9')
        install.click(); box.wait_for(); ok('code : demandé avant d’installer', install.is_disabled() and not served)
        pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/maj_code.png')
        box.fill(code(NEW)); install.click(); again.wait_for(); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/maj_refus.png')
        ok('GitHub piraté : la fausse version est refusée, sans même être téléchargée', 'ce code n’est pas celui de cette version' in pg.inner_text('body') and not served and open(exe).read() == 'ancien')
        r = [pg.evaluate("(b)=>fetch('/api/update',{method:'POST',body:b}).then(r=>r.json())", b) for b in ('', '{}', 'null', '{"code":["x"]}')]
        ok('sans code : refusé par le serveur aussi', all(not x['ok'] and 'code' in x['error'] for x in r) and not served, r)
        mode = 'coupe'; again.click(); pg.get_by_text('le téléchargement s’est interrompu').wait_for()
        ok('coupée : le code reste écrit', box.input_value() == code(NEW))
        s = seen(); ok('coupée : la barre avançait, puis le motif et « Réessayer »', 10 < max(s) < 60 and 'Pas installée : le téléchargement s’est interrompu' in pg.inner_text('body') and not bar.count(), s)
        ok('coupée : rien n’est remplacé', open(exe).read() == 'ancien' and not os.path.exists(f'{DIR}/Noobtrack-nouveau.exe'))
        mode = 'faux'; pg.get_by_role('button', name='Réessayer', exact=True).click(); pg.get_by_text('empreinte SHA-256').wait_for()
        ok('fichier différent : refusé, rien n’est remplacé', open(exe).read() == 'ancien')
        mode = 'bon'; pg.evaluate('__vu.length=0'); pg.get_by_role('button', name='Réessayer', exact=True).click()
        until("(+document.querySelector('[aria-label=\"Avancée de la mise à jour\"]')?.getAttribute('aria-valuenow'))>=40"); pg.wait_for_timeout(350)
        pg.screenshot(path=f'{OUT}/maj_barre.png')
        until("__vu.includes('Redémarrage…')"); pg.screenshot(path=f'{OUT}/maj_redemarrage.png')
        s = seen(); ok('la barre avance sans reculer', len(s) >= 5 and s == sorted(s) and s[-1] >= 80, s)
        until('window.__vu===undefined')  # reloaded
        pg.get_by_label('Mot de passe', exact=True).wait_for(); ok('redémarrée : la page revient toute seule', True)
        ok('le nouveau fichier a pris la place, l’ancien est gardé', open(exe, 'rb').read() == NEW and open(f'{DIR}/Noobtrack-ancien.exe').read() == 'ancien')
        ok('l’ancienne version est arrêtée', srv.wait(5) == 0)
        ok('aucune erreur', not errors, errors); b.close()
finally:
    srv.kill()
    if os.path.exists(f'{DIR}/pid'):
        try: os.kill(int(open(f'{DIR}/pid').read()), 9)
        except ProcessLookupError: pass
    hub.shutdown()
raise SystemExit(1 if ko else 0)
