"""Onglet « Prix » : derniers chiffres gardés avec leur jour, nouvel essai tout seul, bouton « Réessayer ». Cours et comptes fictifs."""
import json, os, sys, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
ok = lambda name, cond, more='': print('OK' if cond else 'KO', name, '' if cond else more)
today = datetime.date.today(); Y = today.year
days = [d.isoformat() for d in (today - datetime.timedelta(days=i) for i in range(11 * 365, -1, -1)) if d.weekday() < 5]
pts = [{'date': d, 'open': 40 + i / 80, 'close': 40.2 + i / 80, 'high': 41 + i / 80, 'low': 39 + i / 80, 'volume': 1000} for i, d in enumerate(days)]
value = {'name': 'Fictif', 'sector': 'Industrials', 'currency': 'EUR', 'accounts': 'EUR', 'ttm': None, 'balance': [], 'sources': ['yahoo'], 'checked': 0,
         'years': [{'end': f'{y}-12-31', 'eps': 3 * 1.05 ** (y - Y + 1), 'fcf': 2.6, 'ocf': 5, 'bv': 30} for y in range(Y - 10, Y)]}
company = {'lei': 'X', 'name': 'Fictif', 'currency': 'EUR', 'reports': [], 'years': [{'end': f'{y}-12-31', 'revenue': 1e9, 'opIncome': 1e8, 'netIncome': 8e7, 'equity': 5e8, 'assets': 1e9, 'eps': 3} for y in range(Y - 5, Y)]}
down = {'valorisation': True, 'entreprise': True, 'historique': False, 'dividends': False}; asked = {k: 0 for k in down}
def route(r):
    k = r.request.url.split('/')[-1]; asked[k] += 1; send = lambda x, s=200: r.fulfill(status=s, content_type='application/json', body=json.dumps(x))
    if k in ('valorisation', 'entreprise'): return send({'error': 'pas de réponse, réessaie dans un moment'}, 502) if down[k] else send(value if k == 'valorisation' else company)
    b = json.loads(r.request.post_data)
    if down[k]: return send({'results': {t: {'error': 'pas de réponse'} for t in b['tickers']}})
    if k == 'dividends': return send({'results': {t: {'currency': 'EUR', 'toEur': 1, 'splits': [], 'dividends': [{'date': f'{y}-06-10', 'amount': 2} for y in range(Y - 9, Y + 1)]} for t in b['tickers']}})
    send({'results': {t: {'currency': 'EUR', 'points': pts[::21] if b.get('range') == 'max' else pts} for t in b['tickers']}})
AGE = """(ms)=>new Promise((done,ko)=>{const r=indexedDB.open('noobitracker-cours',1);r.onsuccess=()=>{const s=r.result.transaction('cours','readwrite').objectStore('cours'),g=s.get('liste');
g.onsuccess=()=>{const v=JSON.parse(g.result||'{}');for(const k in v)v[k].at-=ms;s.put(JSON.stringify(v),'liste').onsuccess=()=>{r.result.close();done(Object.keys(v))}}};r.onerror=ko})"""
def sheet(pg, tab):
    pg.get_by_role('button', name='Mes titres').first.click(); pg.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]').first.click()
    d = pg.get_by_role('dialog'); d.get_by_role('tablist', name='La fiche').get_by_role('tab', name=tab).click(); return d
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1500, 'height': 1000}); pg.set_default_timeout(12000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    for k in down: pg.route(f'**/api/{k}', route)
    seed(pg); d = sheet(pg, 'Prix'); band = d.get_by_role('region', name='Chère ou pas ?'); again = d.get_by_role('button', name='Réessayer')
    # Rien de gardé, Yahoo muet
    again.wait_for(); ok('rien de gardé : « Réessayer », et l’appli le fait seule', d.get_by_text('L’appli réessaie toute seule').count() == 1); pg.screenshot(path=f'{OUT}/prix_non_lu.png')
    n = asked['valorisation']; again.click(); pg.wait_for_timeout(700); ok('« Réessayer » redemande tout de suite', asked['valorisation'] == n + 1, str(asked)); again.wait_for()
    down['valorisation'] = False; band.wait_for(); ok('nouvel essai tout seul : le prix arrive', d.get_by_text('cours n’ont pas pu').count() == 0)
    down['entreprise'] = False; d.get_by_role('tab', name='Entreprise').click(); d.get_by_text('En bref').or_(d.get_by_text('Bénéfice')).first.wait_for(timeout=20000); ok('Entreprise : nouvel essai tout seul', d.get_by_text('n’ont pas pu être lus').count() == 0)
    pg.wait_for_timeout(1000); names = pg.evaluate(AGE, 864e5); ok('chiffres gardés', 'prix|SGO.PA' in names, str(names))
    # Le lendemain, plus rien ne répond
    for k in down: down[k] = True
    pg.evaluate("()=>{const k='noobtrack-valorisation',v=JSON.parse(localStorage.getItem(k));for(const i in v)v[i].at-=8*864e5;localStorage.setItem(k,JSON.stringify(v))}")
    pg.reload(); d = sheet(pg, 'Prix'); d.get_by_role('region', name='Chère ou pas ?').wait_for(); d.get_by_text('Yahoo ne répond pas').first.wait_for()
    ok('sans réponse : derniers chiffres et leur jour', d.get_by_text('Cours lus le').count() == 1); ok('l’onglet garde son avis', 'Non lu' not in d.get_by_role('tablist', name='La fiche').get_by_role('tab', name='Prix').inner_text()); pg.screenshot(path=f'{OUT}/prix_garde.png')
    for k in down: down[k] = False
    d.get_by_text('Yahoo ne répond pas').first.wait_for(state='detached', timeout=20000); ok('mis à jour tout seul', d.get_by_role('region', name='Chère ou pas ?').count() == 1)
    ok('aucune erreur', not errs, str(errs)); b.close()
