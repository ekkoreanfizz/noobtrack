"""Fiche d'un titre et dividendes : dernières lectures gardées sur l'ordinateur, affichées sans attendre Yahoo à la 2e ouverture."""
import json, os, sys, time, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
SOON = 6  # Yahoo ne répond pas pendant ces mesures : la courbe ne peut venir que de l’ordinateur, seule la vitesse de la machine de test varie
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
ok = lambda name, cond, more='': print('OK' if cond else 'KO', name, '' if cond else more)
today = datetime.date.today(); days = [today - datetime.timedelta(days=i) for i in range(5 * 365, -1, -1)]; days = [d.isoformat() for d in days if d.weekday() < 5]
held = []; mode = {'hold': False, 'down': False}
def reply(r): r.fulfill(status=200, content_type='application/json', body=body(r))
def body(r):
    b = json.loads(r.request.post_data); bad = {t: {'error': 'pas de réponse'} for t in b['tickers']}
    if mode['down']: return json.dumps({'results': bad})
    if 'dividends' in r.request.url: return json.dumps({'results': {t: {'currency': 'EUR', 'toEur': 1, 'splits': [], 'dividends': [{'date': f'{y}-06-10', 'amount': 2} for y in range(today.year - 5, today.year + 1)]} for t in b['tickers']}})
    pts = [{'date': d, 'open': 60 + i / 60, 'close': 60.5 + i / 60, 'high': 61 + i / 60, 'low': 59 + i / 60, 'volume': 1000} for i, d in enumerate(days)]
    return json.dumps({'results': {t: {'currency': 'EUR', 'points': pts[::21] if b.get('range') == 'max' else pts} for t in b['tickers']}})
def route(r): held.append(r) if mode['hold'] else reply(r)
AGE = """(ms)=>new Promise((done,ko)=>{const r=indexedDB.open('noobitracker-cours',1);r.onsuccess=()=>{const s=r.result.transaction('cours','readwrite').objectStore('cours'),g=s.get('liste');
g.onsuccess=()=>{const v=JSON.parse(g.result||'{}');for(const k in v)v[k].at-=ms;s.put(JSON.stringify(v),'liste').onsuccess=()=>{r.result.close();done(Object.keys(v))}}};r.onerror=ko})"""
def go(pg, name): pg.locator('aside nav button').filter(has=pg.locator(f'span:text-is("{name}")')).click()
def sheet(pg):  # from the Dividendes tab
    pg.get_by_role('button', name='Saint-Gobain').first.click(); return pg.get_by_role('dialog')
def dividends(pg): go(pg, 'Investissements'); pg.get_by_role('tab', name='Dividendes').click(); return pg.get_by_label('Tes dividendes des 12 prochains mois')
def timed(what): t = time.time(); what.first.wait_for(timeout=15000); return time.time() - t
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1500, 'height': 1000}); pg.set_default_timeout(9000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.route('**/api/dividends', route); pg.route('**/api/historique', route)
    seed(pg); bars = dividends(pg).locator('.recharts-bar'); bars.first.wait_for()
    d = sheet(pg); chart = d.locator('canvas'); chart.first.wait_for(); pg.wait_for_timeout(1500)
    names = pg.evaluate(AGE, 864e5); ok('dividendes et cours de la fiche gardés', {'dividendes', 'cours|10y|SGO.PA', 'cours|max|SGO.PA'} <= set(names), str(names))
    # Le lendemain : Yahoo tarde à répondre
    mode['hold'] = True; pg.reload(); s = timed(dividends(pg).locator('.recharts-bar')); ok('dividendes tout de suite', s < SOON, f'{s:.1f} s')
    ok('dividendes : leur jour est écrit', pg.get_by_text('Dividendes lus le').count() == 1)
    d = sheet(pg); s = timed(d.locator('canvas')); ok('fiche : graphique tout de suite', s < SOON, f'{s:.1f} s')
    ok('fiche : jour des cours écrit', d.get_by_text('mise à jour en cours').count() == 1); os.makedirs(OUT, exist_ok=True); pg.screenshot(path=f'{OUT}/fiche_gardee.png')
    ok('Yahoo n’a encore rien répondu', len(held) > 0); mode['hold'] = False
    while held: reply(held.pop(0)); pg.wait_for_timeout(50)
    d.get_by_text('mise à jour en cours').wait_for(state='detached'); ok('fiche mise à jour ensuite, sans rien faire', d.locator('canvas').count() > 0); pg.wait_for_timeout(1500)
    # Yahoo ne répond pas
    pg.evaluate(AGE, 864e5); mode['down'] = True; pg.reload(); box = dividends(pg); box.locator('.recharts-bar').first.wait_for(); pg.get_by_text('Yahoo ne répond pas').first.wait_for(); ok('sans réponse : derniers dividendes et leur jour', True)
    d = sheet(pg); d.get_by_text('Yahoo ne répond pas').first.wait_for(); d.locator('canvas').first.wait_for(); ok('sans réponse : dernière fiche et son jour', True)
    ok('aucune erreur', not errs, str(errs)); b.close()
