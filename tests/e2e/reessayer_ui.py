"""Quand Yahoo ne répond pas : un bouton « Réessayer » sur chaque page touchée, et un seul clic relit tout. Mes titres : les noms ne sont pas coupés par une étiquette."""
import json, os, sys, datetime; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H
from playwright.sync_api import sync_playwright
ok = lambda name, cond, more='': print('OK' if cond else 'KO', name, '' if cond else more)
today = datetime.date.today(); days = [today - datetime.timedelta(days=i) for i in range(5 * 365, -1, -1)]; days = [d.isoformat() for d in days if d.weekday() < 5]
mode = {'down': True}
def history(r):
    if mode['down']: return r.fulfill(status=502, content_type='application/json', body='{"error":"Yahoo ne répond pas"}')
    b = json.loads(r.request.post_data)
    if 'dividends' in r.request.url: res = {t: {'currency': 'EUR', 'toEur': 1, 'splits': [], 'dividends': [{'date': f'{y}-06-10', 'amount': 2} for y in range(today.year - 5, today.year + 1)]} for t in b['tickers']}
    elif 'crises' in r.request.url: res = {}
    else: res = {t: {'currency': 'EUR', 'points': [{'date': d, 'open': 60 + i / 60, 'close': 60.5 + i / 60, 'high': 61 + i / 60, 'low': 59 + i / 60, 'volume': 1000} for i, d in enumerate(days)]} for t in b['tickers']}
    r.fulfill(status=200, content_type='application/json', body=json.dumps({'results': res}))
def bench(r):
    if mode['down']: return history(r)
    b = json.loads(r.request.post_data); r.fulfill(status=200, content_type='application/json', body=json.dumps({'benchmarks': [{'date': d, **{t: 60 + i / 60 for t in b['tickers']}} for i, d in enumerate(days)], 'errors': {}}))
def go(pg, name): pg.locator('aside nav button').filter(has=pg.locator(f'span:text-is("{name}")')).click()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1500, 'height': 1000}); pg.set_default_timeout(12000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    for u in ('historique', 'dividends', 'crises'): pg.route(f'**/api/{u}', history)
    quotes = {'quotes': [dict(ticker=t, symbol=t, resolvedSymbol=t, price=px, changePercent=.5, currency='EUR', marketTime=f'{today}T16:35:00.000Z') for (_, t, _, _, _, px, _, _) in H]}
    pg.route('**/api/stock-quotes', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(quotes)))
    pg.route('**/api/benchmark-history', bench); seed(pg)
    main = pg.locator('main'); again = main.get_by_role('button', name='Réessayer')
    def check(name, open_, back):
        mode['down'] = True; open_(); again.first.wait_for(); n = again.count(); ok(f'{name} : bouton « Réessayer »', n > 0 and main.get_by_text('Réessaie plus tard').count() == 0)
        mode['down'] = False; again.first.click(); back().first.wait_for(); again.first.wait_for(state='detached') if again.count() else None
        ok(f'{name} : un seul clic relit toutes les cartes ({n})', again.count() == 0, str(again.count()))
    tab = lambda page, name: (go(pg, page), pg.get_by_role('tab', name=name).click())
    check('Dividendes', lambda: tab('Investissements', 'Dividendes'), lambda: main.locator('.recharts-bar'))
    check('Performance', lambda: (go(pg, 'Investissements'), pg.get_by_role('tab', name='Mes comptes').click(), pg.get_by_role('button', name='Performance détaillée').click()), lambda: main.locator('.recharts-line'))
    pg.reload(); check('Mon risque', lambda: tab('Investissements', 'Mon risque'), lambda: main.get_by_text('Ce qui pèse le plus'))
    pg.reload(); check('Secteurs', lambda: go(pg, 'Secteurs'), lambda: main.locator('section'))
    pg.reload(); check('Marché, Semaine', lambda: tab('Marché', 'Semaine'), lambda: main.get_by_label('Tes lignes depuis lundi').locator('li'))
    pg.set_viewport_size({'width': 2200, 'height': 1300}); go(pg, 'Mes titres'); badge = main.get_by_text('Très forte hausse récente'); badge.first.wait_for()
    cut = pg.evaluate("[...document.querySelectorAll('main button[title^=\"Ouvrir la fiche\"]')].map(b=>b.querySelector('.truncate')).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.innerText)")
    ok('Mes titres : noms entiers à côté des étiquettes', not cut, str(cut)); ok('aucune erreur de page', not errs, str(errs[:3])); b.close()
