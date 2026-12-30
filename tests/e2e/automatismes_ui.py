"""Réglages › Automatismes et bilan du mois : interrupteurs, dossier des relevés, rappel du 1er. Serveur simulé, données fictives."""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seed
def ck(n, ok): print(('OK ' if ok else 'KO ') + n)
SHOT = sys.argv[1] if len(sys.argv) > 1 else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1440, 'height': 1000}); err = []; sent = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    def veille(r):
        if r.request.method == 'GET': return r.fulfill(json={'possible': True, 'on': False})
        sent.append(json.loads(r.request.post_data)); r.fulfill(json={'ok': True})
    pg.route('**/api/veille', veille)
    pg.route('**/api/releves', lambda r: r.fulfill(json={'dossier': 'C:\\Noobtrack\\releves', 'releves': [{'name': 'releve-t4.pdf', 'at': 1}]} if r.request.method == 'GET' else {'ok': True}))
    pg.route('**/api/releves?nom=*', lambda r: r.fulfill(body='pas un vrai pdf', content_type='application/pdf'))
    pg.route('**/api/stock-quotes', lambda r: r.fulfill(json={'quotes': [{'ticker': t, 'price': 75, 'changePercent': 1.2, 'resolvedSymbol': t, 'marketTime': '2027-01-04T16:35:00Z', 'currency': 'EUR'} for t in json.loads(r.request.post_data).get('tickers', [])]}))
    pg.clock.set_fixed_time('2027-01-04T19:00:00')
    y = seed(pg)
    def data(j):
        st = json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s = st['years'][str(st['currentYear'])]
        st['years']['2026'] = st['years'].get('2026') or json.loads(json.dumps(s)); s['brokerEnvelopes'].append({'id': 'per', 'name': 'PER', 'kind': 'PER', 'cash': 0})
        pg.evaluate("([a,b,c])=>{localStorage.setItem('fin-tracker-v2',a);localStorage.setItem('networth-snapshots-v1',b);localStorage.setItem('noobtrack-traces',c)}", [json.dumps(st), json.dumps([{'date': d, 'total': t, 'savings': t, 'investments': 0, 'employeeSavings': 0, 'realEstate': 0} for d, t in (('2026-11-30', 1000), ('2026-12-10', 1100), ('2026-12-31', 1200))]), json.dumps({'SGO.PA': {'droites': [], 'alertes': [{'v': 90, 'up': True, 'd': '2027-01-02'}]}})])
        pg.reload(); pg.wait_for_timeout(1800)
    data(0); pg.get_by_role('button', name='Tout voir').click(); pg.wait_for_timeout(400); t = pg.locator('main').inner_text()
    ck('accueil : bilan prêt et relevé trouvé', 'Ton bilan de décembre est prêt' in t and 'Un relevé trouvé dans ton dossier' in t)
    pg.get_by_role('button', name='Vérifier', exact=True).first.click(); pg.wait_for_timeout(900)
    ck('ouvre Automatismes', pg.get_by_role('tab', name='Automatismes').get_attribute('aria-selected') == 'true')
    sw = pg.get_by_role('switch', name='Le soir, même appli fermée'); sw.click(); pg.wait_for_timeout(700)
    ck('activé, en clair seulement noms et alertes', sw.get_attribute('aria-checked') == 'true' and sent and set(sent[0]['plan']) == {'alerts', 'lines', 'move'} and sent[0]['plan']['alerts'] == [{'symbol': 'SGO.PA', 'name': 'Saint-Gobain', 'v': 90, 'up': True, 'd': '2027-01-02'}] and all(set(l) == {'symbol', 'name'} for l in sent[0]['plan']['lines']))
    rythme = pg.get_by_label('Actualiser les cours', exact=True); ck('cours : toutes les 30 min au départ', rythme.input_value() == '30')
    rythme.select_option('0'); pg.wait_for_timeout(200); ck('cours : à l’ouverture seulement, expliqué et gardé', 'c’est toi qui actualises' in pg.locator('main').inner_text() and json.loads(pg.evaluate("localStorage.getItem('noobtrack-automatismes')"))['every'] == 0)
    rythme.select_option('30'); pg.wait_for_timeout(200)
    if SHOT: pg.screenshot(path=f'{SHOT}/automatismes.png')
    pg.get_by_role('button', name='Envoyer une notification d’essai').click(); pg.wait_for_timeout(300); ck('essai', sent[-1] == {'action': 'essai'})
    pg.get_by_role('button', name='Vérifier', exact=True).click(); pg.wait_for_timeout(2500)
    ck('relevé lu aussitôt, message clair s’il est illisible', 'Impossible de lire ce relevé' in pg.get_by_role('dialog').inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.get_by_role('dialog').count(): pg.get_by_role('dialog').get_by_label('Fermer').first.click()
    pg.get_by_role('button', name='Ignorer').click(); pg.wait_for_timeout(400); ck('relevé ignoré', 'Aucun nouveau relevé' in pg.locator('main').inner_text())
    sw.click(); pg.wait_for_timeout(400); ck('coupé', sent[-1] == {'action': 'couper'} and sw.get_attribute('aria-checked') == 'false')
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Bilan")')).click(); pg.wait_for_timeout(900); t = pg.locator('main').inner_text()
    ck('bilan de décembre ouvert en premier', 'Décembre 2026' in t and 'Ton bilan du mois est prêt' in t)
    if SHOT: pg.screenshot(path=f'{SHOT}/bilan.png')
    pg.locator('aside').get_by_role('button', name='Vue d’ensemble').click(); pg.wait_for_timeout(500); ck('rappel parti après lecture', 'est prêt' not in pg.locator('main').inner_text())
    ck('aucune erreur', not err); print(err)
