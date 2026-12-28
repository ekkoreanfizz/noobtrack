"""Cours passés gardés sur l'ordinateur : les courbes d'Investissements s'affichent sans attendre Yahoo dès la 2e ouverture."""
import json, os, sys, time, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
SOON = 6  # Yahoo ne répond pas pendant ces mesures : la courbe ne peut venir que de l’ordinateur, seule la vitesse de la machine de test varie
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
ok = lambda name, cond, more='': print('OK' if cond else 'KO', name, '' if cond else more)
today = datetime.date.today(); days = [today - datetime.timedelta(days=i) for i in range(5 * 365, -1, -1)]; days = [d.isoformat() for d in days if d.weekday() < 5]
asked = []; held = []; mode = {'hold': False, 'down': False}
def hist(r):
    asked.append(json.loads(r.request.post_data)['tickers'])
    if mode['hold']: held.append(r)  # answered later by the test: Yahoo drags
    else: answer(r)
def answer(r):
    b = json.loads(r.request.post_data)
    if mode['down']: return r.fulfill(status=200, content_type='application/json', body=json.dumps({'benchmarks': [], 'errors': {t: 'fetch failed' for t in b['tickers']}}))
    r.fulfill(status=200, content_type='application/json', body=json.dumps({'benchmarks': [{'date': d, **{t: round(50 + j + i / 40, 3) for j, t in enumerate(b['tickers'])}} for i, d in enumerate(days)], 'errors': {}}))
def invest(pg): pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Investissements")')).click()
def timed(pg, what):
    t = time.time(); what.first.wait_for(timeout=15000); return time.time() - t
AGE = """(ms)=>new Promise((done,ko)=>{const r=indexedDB.open('noobitracker-cours',1);r.onsuccess=()=>{const s=r.result.transaction('cours','readwrite').objectStore('cours'),g=s.get('tout');
g.onsuccess=()=>{const v=JSON.parse(g.result);for(const k in v)v[k].at-=ms;s.put(JSON.stringify(v),'tout').onsuccess=()=>{r.result.close();done(Object.keys(v).length)}}};r.onerror=ko})"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1500, 'height': 1000}); pg.set_default_timeout(9000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.route('**/api/benchmark-history', hist)
    seed(pg); invest(pg)
    band = pg.locator('.page-band'); curve = band.locator('.recharts-area')
    curve.first.wait_for(); pg.get_by_role('tab', name='Performance').click(); perf = pg.get_by_label('Évolution de tes titres'); perf.locator('.recharts-line').first.wait_for()
    ok('chaque titre lu une seule fois pour toutes les cartes', len([t for a in asked for t in a]) == len({t for a in asked for t in a}), str(asked))
    pg.wait_for_timeout(1500)
    # Le lendemain : Yahoo tarde à répondre
    n = pg.evaluate(AGE, 864e5); ok('cours gardés', n >= 8, str(n))
    asked.clear(); mode['hold'] = True; pg.reload(); invest(pg); s = timed(pg, curve); ok('bande : courbe tout de suite', s < SOON, f'{s:.1f} s')
    ok('bande : jour des cours écrit', band.get_by_text('mise à jour en cours').count() == 1)
    os.makedirs(OUT, exist_ok=True); pg.screenshot(path=f'{OUT}/cours_gardes.png')
    pg.get_by_role('tab', name='Performance').click(); s = timed(pg, perf.locator('.recharts-line')); ok('Performance : courbe tout de suite', s < SOON, f'{s:.1f} s')
    pg.get_by_role('tab', name='Mon risque').click(); s = timed(pg, pg.get_by_label('Jusqu’où tes placements sont descendus').locator('.recharts-surface')); ok('Mon risque : courbe tout de suite', s < SOON, f'{s:.1f} s')
    ok('Yahoo n’a encore rien répondu', len(held) > 0); mode['hold'] = False
    for r in held: answer(r)
    pg.get_by_role('tab', name='Performance').click(); perf.locator('.recharts-line').first.wait_for(); pg.get_by_text('mise à jour en cours').first.wait_for(state='detached', timeout=15000); ok('mis à jour ensuite, sans rien faire', True)
    ok('relu une seule fois', len(asked) and len([t for a in asked for t in a]) == len({t for a in asked for t in a}), str(asked))
    pg.wait_for_timeout(1500)
    # Même jour, relu il y a moins d'un quart d'heure
    asked.clear(); pg.reload(); invest(pg); curve.first.wait_for(); pg.wait_for_timeout(2500); ok('cours récents : rien n’est redemandé', not asked, str(asked))
    # Yahoo ne répond pas
    pg.evaluate(AGE, 864e5); mode['down'] = True; pg.reload(); invest(pg); curve.first.wait_for(); band.get_by_text('Yahoo ne répond pas').wait_for(); ok('sans réponse : dernière courbe et son jour', curve.count() == 1)
    pg.evaluate("indexedDB.deleteDatabase('noobitracker-cours')"); pg.reload(); invest(pg); band.get_by_text('n’ont pas pu être lus').wait_for(); ok('rien de gardé et sans réponse : c’est dit', curve.count() == 0)
    ok('aucune erreur', not errs, str(errs)); b.close()
