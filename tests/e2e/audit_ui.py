"""1.9.31, points de l'audit : alertes, confirmation d'un ordre, taxe pas calculée, menu, budget pas tenable, ligne à relier, premier lancement. Données fictives."""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seed
SHOT = os.environ.get('CAPTURES')
def ck(n, ok): print(('OK ' if ok else 'KO ') + n)
def norm(t): return t.replace('\u202f', ' ').replace('\xa0', ' ')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1440, 'height': 1000}); err = []; sent = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    def veille(r):
        if r.request.method == 'GET': return r.fulfill(json={'possible': True, 'on': False})
        sent.append(json.loads(r.request.post_data)); r.fulfill(json={'ok': True})
    pg.route('**/api/veille', veille)
    pg.route('**/api/stock-quotes', lambda r: r.fulfill(json={'quotes': [{'ticker': t, 'price': 75, 'changePercent': 1.2, 'resolvedSymbol': t, 'marketTime': '2026-12-24T12:35:00Z', 'currency': 'EUR'} for t in (json.loads(r.request.post_data).get('tickers') or []) + (json.loads(r.request.post_data).get('nativeTickers') or [])]}))
    pg.route('**/api/search', lambda r: r.fulfill(json={'results': [{'symbol': 'ZZZ.PA', 'name': 'Société Exemple', 'type': 'Action'}]}))
    shot = lambda n, el=None: SHOT and (el or pg).screenshot(path=f'{SHOT}/{n}.png')
    menu = lambda n: (pg.locator('aside nav button').filter(has=pg.locator(f'span:text-is("{n}")')).click(), pg.wait_for_timeout(300), pg.wait_for_function("!document.querySelector('main').innerText.includes('Chargement…')"), pg.wait_for_timeout(600))  # the first opening of a page can take over a second here
    main = lambda: norm(pg.locator('main').inner_text())
    # Premier lancement : le guide seul, sans rangée de « 0 € »
    pg.goto('http://localhost:5173/'); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(900)
    pg.get_by_role('button', name='Commencer', exact=False).first.click(); pg.wait_for_timeout(600)
    ck('premier lancement : pas de 0 €', 'Premiers pas' in main() and '0 €' not in main()); shot('premier-lancement')
    seed(pg)
    def edit(js): pg.evaluate("(code)=>{const st=JSON.parse(localStorage.getItem('fin-tracker-v2')),s=st.years[st.currentYear];(new Function('s',code))(s);localStorage.setItem('fin-tracker-v2',JSON.stringify(st))}", js); pg.reload(); pg.wait_for_timeout(1500)
    pg.evaluate("localStorage.setItem('noobtrack-traces', JSON.stringify({'SGO.PA':{droites:[],alertes:[{v:60,up:false,d:'2026-12-20'}]},'ZZZ.PA':{droites:[],alertes:[{v:120,up:true,d:'2026-12-21'}]}}))")
    edit("s.budgetSavings=[{id:'s1',name:'PEA',amount:1900},{id:'s2',name:'Virement livret A',amount:800}]")
    # Menu
    side = norm(pg.locator('aside').inner_text()); ck('menu : montants', side.count('€') >= 4); shot('menu', pg.locator('aside'))
    pg.locator('aside').get_by_role('button', name='Réglages').click(); pg.wait_for_timeout(700)
    sw = pg.get_by_role('switch', name='Montants dans le menu'); sw.click(); pg.wait_for_timeout(300)
    ck('menu : montants retirés', '€' not in pg.locator('aside').inner_text()); shot('reglage-menu'); sw.click(); pg.wait_for_timeout(200)
    # Budget
    menu('Budget'); t = main(); ck('budget : pas tenable', 'épargne prévue : pas tenable' in t and 'd’épargne en moins' in t and 'taux d’épargne' not in t); shot('budget')
    ck('budget : ligne à relier', 'Pas reliée à ton Livret A' in t)
    pg.get_by_role('button', name='Relier', exact=True).scroll_into_view_if_needed(); shot('relier')
    pg.get_by_role('button', name='Relier', exact=True).click(); pg.wait_for_timeout(500); ck('budget : reliée', 'Pas reliée' not in main())
    menu('Bilan'); ck('bilan : épargne et reste', 'Il manque' in main() and 'Épargne' in main()); shot('bilan')
    # Alertes
    menu('Mes titres'); c = pg.get_by_role('region', name='Tes alertes de prix'); c.wait_for(); t = norm(c.inner_text())
    ck('alertes : liste', 'Tes alertes de prix · 2' in t and 'sous 60,00' in t and 'au-dessus de 120,00' in t); ck('alertes : notifications coupées', 'Les notifications sont coupées' in t); shot('alertes', c); shot('mes-titres')
    c.get_by_role('button', name='Activer').click(); pg.wait_for_timeout(700); ck('alertes : activées', sent and sent[0]['action'] == 'garder' and len(sent[0]['plan']['alerts']) == 2 and 'coupées' not in c.inner_text())
    c.get_by_role('button', name='Supprimer l’alerte ZZZ.PA', exact=False).click(); pg.wait_for_timeout(300); ck('alertes : supprimée', 'prix · 1' in norm(c.inner_text()))
    ck('pas de recherche dans « Mes titres »', pg.locator('main').get_by_role('combobox').count() == 0)
    # Ordre
    menu('Investissements'); ck('séance de la veille', 'Hier' in main())
    pg.locator('main').get_by_role('button', name='PEA', exact=False).first.click(); pg.wait_for_timeout(600)
    openit = lambda: (pg.get_by_role('button', name='Nouvel ordre', exact=False).first.click(), pg.wait_for_timeout(500))
    openit(); d = pg.get_by_role('dialog', name='Nouvel ordre'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500); ck('Échap ferme l’ordre', d.count() == 0)
    openit(); d.get_by_role('combobox', name='Rechercher un titre').fill('exemple'); pg.wait_for_timeout(700); d.locator('[role=listbox] [role=option]').first.click(); pg.wait_for_timeout(900)
    ck('taxe pas calculée : dit', 'Taxe d’achat pas calculée' in d.inner_text())
    d.get_by_label('Quantité').fill('10'); d.get_by_label('Cours d’exécution (€)').fill('20'); pg.wait_for_timeout(300); shot('ordre')
    d.get_by_role('button', name='Enregistrer l’achat').click(); pg.wait_for_timeout(600); m = norm(pg.locator('body').inner_text())
    ck('achat confirmé', 'Achat noté : 10 Société Exemple' in m); shot('achat-note')
    pg.get_by_role('button', name='Annuler').last.click(); pg.wait_for_timeout(700)
    ck('achat annulé', not pg.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('fin-tracker-v2'))).includes('Société Exemple')"))
    ck('aucune erreur', not err); print(err)
