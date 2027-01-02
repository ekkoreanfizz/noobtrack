"""Investissements : PER lu sur relevé avec sa courbe, onglets, Frais en petite carte, renommer au double-clic, ordre sans choix du compte. Données fictives."""
import json, math, os, sys, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H
from playwright.sync_api import sync_playwright
ok = lambda name, cond, more='': print('OK' if cond else 'KO', name, '' if cond else more)
URL = os.environ.get('SHOT_URL'); OUT = os.environ.get('SHOT_DIR')  # images avant / après : une autre adresse, sans vérifier
today = datetime.date.today(); D = lambda n: (today - datetime.timedelta(days=n)).isoformat(); ISIN = 'LU1681043599'; PX = {h[1]: h[5] for h in H}
days = [D(i) for i in range(5 * 365, -1, -1) if (today - datetime.timedelta(days=i)).weekday() < 5]
def close(t, i):  # monte sur 5 ans, avec une vraie baisse au milieu
    n = len(days) - 1 - i; dip = .22 * max(0, 1 - abs(n - 480) / 160); return round(PX.get(t, 40) * (1 - n * .0004) * (1 - dip) * (1 + .012 * math.sin(i / 9)), 3)
def bench(r):
    ts = json.loads(r.request.post_data)['tickers']; r.fulfill(status=200, content_type='application/json', body=json.dumps({'benchmarks': [{'date': d, **{t: close(t, i) for t in ts}} for i, d in enumerate(days)], 'errors': {}}))
def quotes(r):
    b = json.loads(r.request.post_data or '{}'); q = lambda t, **k: {'ticker': t, 'price': PX.get(t, 40), 'changePercent': .5, 'marketTime': f'{today}T16:35:00.000Z', 'resolvedSymbol': t, 'currency': 'EUR', **k}
    r.fulfill(status=200, content_type='application/json', body=json.dumps({'quotes': [q(t) for t in b.get('tickers') or []] + [q('CW8.PA', isin=i, price=40) for i in b.get('isins') or []]}))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 2396, 'height': 1261}); pg.set_default_timeout(9000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{}')); pg.route('**/api/benchmark-history', bench); pg.route('**/api/stock-quotes', quotes)
    if URL: real = pg.goto; pg.goto = lambda u, **k: real(u.replace('http://localhost:5173', URL), **k)
    y = seed(pg); st = json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s = st['years'][y]
    for i, o in enumerate(s['brokerOrders']): o.update(date=D(500 - i), price=round(o['price'] * .85, 2))
    s['brokerOrders'][0].update(date=D(1), fees=1.99)
    lines = lambda v: [{'name': 'ETF MONDE EXEMPLE', 'isin': ISIN, 'units': 100, 'value': v}, {'name': 'FONDS PRIVE EXEMPLE', 'units': 10, 'value': 1000}]
    s['brokerEnvelopes'].append({'id': 'per1', 'name': 'PER exemple', 'kind': 'PER', 'cash': 0, 'contract': {'presetId': 'autre', 'mode': 'libre', 'fees': {'entryPct': 0, 'mgmtUcPct': .5, 'mgmtEuroPct': 0, 'pilotPct': .35, 'tradePct': 0}},
        'statements': [{'date': D(200), 'contract': 'X', 'paidIn': 4000, 'value': round(100 * close(ISIN, len(days) - 143) + 1000, 2), 'lines': lines(round(100 * close(ISIN, len(days) - 143), 2)), 'payments': [], 'balanced': True, 'sumLines': 5000}]})
    for i, (n, t, q, pr, px, ty) in enumerate([('ETF MONDE EXEMPLE', ISIN, 100, 32, 40, 'ETF'), ('FONDS PRIVE EXEMPLE', 'UC-FONDS', 10, 80, 100, 'Fonds')]):
        s['holdings'].append(dict(id=f'hp{i}', name=n, ticker=t, type=ty, sectors=[], regions=[], qty=q, pru=pr, price=px, manualPrice=px, dividend=0, envelopeId='per1'))
        s['brokerOrders'].append(dict(id=f'op{i}', envelopeId='per1', ticker=t, name=n, side='buy', qty=q, price=pr, fees=0, ttf=0, date=D(200), initial=True))
    pg.evaluate("v=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload()
    shot = lambda n: OUT and pg.screenshot(path=f'{OUT}/{n}.png')
    menu = lambda: pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Investissements")')).click()
    menu(); band = pg.locator('.page-band'); band.locator('.recharts-area').first.wait_for(); pg.wait_for_timeout(1500); shot('1-comptes')
    fees = pg.get_by_role('region', name='Frais'); fees.scroll_into_view_if_needed(); pg.wait_for_timeout(300); shot('2-frais')
    if URL:
        pg.locator('button[title="Ouvrir PER exemple et ses lignes"]').click(); pg.wait_for_timeout(2000); pg.evaluate("document.getElementById('main-scroll').scrollTop=0"); shot('3-per'); pg.get_by_role('button', name='Nouvel ordre').click(); pg.wait_for_timeout(800); shot('4-ordre')
        pg.keyboard.press('Escape'); pg.get_by_role('button', name='Tous les comptes').click(); pg.get_by_role('tab', name='Mon risque').click(); pg.wait_for_timeout(2500); shot('5-risque'); b.close(); sys.exit()
    tabs = pg.get_by_role('tablist', name='Investissements').get_by_role('tab').all_inner_texts(); ok('onglets : Dividendes avant Mon risque, plus de Performance', tabs == ['Mes comptes', 'Dividendes', 'Mon risque'], str(tabs))
    ok('performance sur 1 an, écrite en gros', band.locator('b').first.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)') >= 20 and 'sur 1 an' in band.inner_text())
    w = lambda l: l.bounding_box()['width']; grid = w(pg.get_by_role('region', name='Tes comptes')); ok('Frais : une demi-ligne', w(fees) < grid * .52, str((w(fees), grid)))
    ok('Frais : payé et par an séparés', 'payés en' in fees.inner_text() and 'gestion : environ' in fees.inner_text(), fees.inner_text())
    pg.get_by_role('button', name='Frais', exact=True).click(); pg.wait_for_timeout(600); ok('Frais ouverts : toute la ligne', w(fees) > grid * .98); pg.get_by_role('button', name='Frais', exact=True).click(); pg.wait_for_timeout(600)
    det = pg.get_by_role('region', name='Performance détaillée'); pg.get_by_role('button', name='Performance détaillée').click(); det.locator('.recharts-line').first.wait_for()
    ok('Performance détaillée : gagné en tout, indice, gain par titre', all(x in det.inner_text() for x in ('Gagné en tout', 'Toi face à un indice', 'Ce qui fait ton gain'))); pg.get_by_role('button', name='Performance détaillée').click()
    name = pg.get_by_text('PER exemple', exact=True); name.dblclick(); box = pg.get_by_label('Nom du compte'); box.fill('Mon PER'); box.press('Enter'); pg.wait_for_timeout(500)
    ok('double-clic : compte renommé, page restée ouverte', pg.get_by_text('Mon PER', exact=True).count() == 1 and band.get_by_text('Investissements ·').count() == 1)
    pg.get_by_text('Mon PER', exact=True).click(); h1 = pg.locator('h1', has_text='Mon PER'); h1.wait_for(); ok('un clic sur le nom ouvre le compte', True)
    band.locator('.recharts-area').first.wait_for(); ok('PER lu sur relevé : une courbe', 'Performance du Mon PER' in band.inner_text())
    h1.dblclick(); pg.locator('main input').first.fill('PER Aube'); pg.keyboard.press('Enter'); pg.locator('h1', has_text='PER Aube').wait_for(); ok('renommé depuis le compte', True)
    pg.get_by_role('button', name='Nouvel ordre').click(); d = pg.get_by_role('dialog', name='Nouvel ordre'); d.wait_for(); ok('ordre : le compte n’est plus demandé, il est écrit en haut', d.locator('label', has_text='Compte').count() == 0 and 'PER Aube' in d.inner_text())
    pg.keyboard.press('Escape'); pg.get_by_role('button', name='Tous les comptes').click(); pg.get_by_role('tab', name='Mon risque').click(); risk = pg.get_by_label('Jusqu’où tes placements sont descendus'); risk.locator('.recharts-surface').first.wait_for()
    t = ' '.join(risk.locator('svg text').all_text_contents()); ok('Mon risque : un repère par trimestre, mois écrits', risk.locator('line.recharts-cartesian-axis-tick-line').count() >= 18 and 'juil.' in t, str((risk.locator('line.recharts-cartesian-axis-tick-line').count(), t)))
    ok('aucune erreur', not errs, str(errs)); b.close()
