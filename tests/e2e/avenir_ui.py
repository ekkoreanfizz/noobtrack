"""Page « Avenir » : retraite, transmission, projection. Données fictives."""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seed
def ck(n, ok): print(('OK ' if ok else 'KO ') + n)
SHOT = sys.argv[1] if len(sys.argv) > 1 else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1440, 'height': 1000}); err = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    y = seed(pg)
    pg.locator('aside').get_by_role('button', name='Avenir').click(); pg.wait_for_timeout(700)
    text = lambda: pg.locator('main').inner_text().replace('\u202f', ' ').replace('\u00a0', ' ')
    shot = lambda n: SHOT and pg.screenshot(path=f'{SHOT}/{n}.png')
    t = text(); ck('retraite : rien d’inventé avant les réponses', 'Réponds aux questions' in t and '—' in t)
    a = pg.get_by_label('Tes réponses')
    a.get_by_label('Ton âge').fill('32'); a.get_by_label('Tu voudrais partir').fill('64'); a.get_by_label('Ta pension').fill('1750'); a.get_by_label('Ce que tu voudrais').fill('2400')
    a.get_by_role('button', name='Terminé').click(); pg.wait_for_timeout(300); t = text()
    ck('retraite : total et but', 'dans 32 ans' in t and 'Pension 1 750 €' in t and 'ton but : 2 400 €' in t and 'pour ton but' in t or 'de plus que ton but' in t); shot('retraite')
    s = pg.get_by_label('Ce que ça suppose'); ck('suppositions du Budget', '500 € par mois' in text() and '2 · 4 · 6 % par an' in text() and 'Prudent · 2 % par an' in text().replace('\n', ' '))
    before = pg.get_by_label('À la retraite').inner_text(); s.get_by_role('button', name='Modifier').click(); s.get_by_label('Tes placements rapportent, moyen').fill('1'); pg.wait_for_timeout(200)
    ck('le calcul suit', pg.get_by_label('À la retraite').inner_text() != before); s.get_by_role('button', name='Revenir aux valeurs').click(); pg.wait_for_timeout(200); ck('retour', pg.get_by_label('À la retraite').inner_text() == before)
    pg.get_by_role('radio', name='Prudent').click(); pg.wait_for_timeout(200); ck('scénario prudent au clic', 'scénario prudent' in text() and pg.get_by_label('À la retraite').inner_text() != before); pg.get_by_role('radio', name='Moyen').click()
    pg.get_by_role('tab', name='Transmission').click(); c = pg.get_by_label('Ta situation', exact=True)
    c.get_by_role('button', name='Marié·e').click(); c.get_by_role('button', name='Enfants').click(); c.get_by_role('button', name='2', exact=True).click(); c.get_by_role('button', name='Terminé').click(); pg.wait_for_timeout(300); t = text()
    ck('transmission : calcul affiché', '2 enfants' in t and '100 000 €' in t and 'sans impôt' in t); shot('transmission')
    pg.get_by_role('tab', name='Projection').click(); pg.wait_for_timeout(500); ck('projection : taux de la retraite', 'à 4 % par an, prix : +2 % par an' in text()); shot('projection')
    pg.get_by_role('button', name='modifier', exact=True).click(); pg.get_by_label('Rendement / an').fill('5'); pg.wait_for_timeout(300); pg.get_by_role('tab', name='Retraite').click(); pg.wait_for_timeout(300); ck('un taux changé dans Projection change la retraite', '3 · 5 · 7 % par an' in text())
    pg.reload(); pg.wait_for_timeout(1000); st = json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
    ck('gardé', st['retirement']['pension'] == 1750 and st['estate']['count'] == 2); ck('aucune erreur', not err); print(err)
