"""« Et ton patrimoine entier ? » (Investissements, Mon risque) : la carte suit la crise choisie et son compte tombe juste. Sans réponse de Yahoo, pas de carte."""
import json, os, re, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
ok = lambda name, cond, more='': print('OK' if cond else 'KO', name, '' if cond else more)
mode = {'down': False}
def crises(r):
    if mode['down']: return r.fulfill(status=502, content_type='application/json', body='{"error":"Yahoo ne répond pas"}')
    r.fulfill(status=200, content_type='application/json', body=json.dumps({'results': {s: {'changes': {'2008': -50, '2020': -30, '2022': -10}} for s in json.loads(r.request.post_data)['symbols']}}))
num = lambda s: int(re.sub(r'[^\d]', '', s) or 0)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 2535, 'height': 1350}); pg.set_default_timeout(12000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.route('**/api/crises', crises)
    pg.route('**/api/stock-quotes', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'quotes': [dict(ticker=t, symbol=t, resolvedSymbol=t, price=px, changePercent=.5, currency='EUR', marketTime='2026-12-24T16:35:00.000Z') for (_, t, _, _, _, px, _, _) in H]})))
    seed(pg); pg.evaluate("localStorage.setItem('noobtrack-zoom', '80')"); pg.reload()
    def risk():
        pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Investissements")')).click(); pg.get_by_role('tab', name='Mon risque').click()
    risk(); card = pg.get_by_label('Et ton patrimoine entier ?'); card.wait_for()
    left = lambda: num(card.locator('.text-\\[34px\\]').inner_text())
    rows = lambda: sum(num(x) for x in card.locator('li .min-w-\\[80px\\]').all_inner_texts())
    first = left(); ok('2008 : le compte y est', abs(first - rows()) <= 3, f'{first} et {rows()}')
    ok('2008 : le logement baisse', card.locator('li', has_text='Immobilier').get_by_text('−24').count() == 1)
    ok('vrai temps de retour, dit comme celui d’un indice', card.get_by_text('6 ans et 4 mois').count() == 1 and card.get_by_text('C’est le temps d’un indice').count() == 1)
    card.scroll_into_view_if_needed(); pg.screenshot(path=f'{OUT}/crise.png'); card.screenshot(path=f'{OUT}/crise_carte.png')
    card.get_by_role('radio', name='2020').click(); card.get_by_text('Si 2020 revenait').wait_for()
    ok('2020 : il reste plus, le logement ne bouge pas', left() > first and abs(left() - rows()) <= 3 and card.locator('li', has_text='Immobilier').get_by_text('inchangé').count() == 1)
    box = card.bounding_box(); ok('rien ne dépasse', all((r := x.bounding_box())['x'] + r['width'] <= box['x'] + box['width'] + 1 for x in card.locator('li').all()))
    pg.evaluate("document.documentElement.classList.add('dark')"); card.screenshot(path=f'{OUT}/crise_sombre.png')
    mode['down'] = True; pg.reload(); risk(); pg.get_by_text('Ce qui pèse le plus').wait_for(); pg.get_by_role('button', name='Réessayer').first.wait_for()
    ok('sans réponse : pas de carte', card.count() == 0); ok('aucune erreur', not errs, str(errs)); b.close()
