"""Page « Crédits » et réserve de sécurité (Épargne)."""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from seed import seed
def ck(n, ok): print(('OK ' if ok else 'KO ') + n)
SHOT = sys.argv[1] if len(sys.argv) > 1 else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1440, 'height': 1000}); err = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    y = seed(pg)
    nav = lambda n: (pg.locator('aside').get_by_role('button', name=n, exact=False).first.click(), pg.wait_for_timeout(700))
    state = lambda: json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
    text = lambda: pg.locator('main').inner_text().replace('\u202f', ' ').replace('\u00a0', ' ')
    net = lambda: int(''.join(c for c in pg.get_by_label('Patrimoine net').locator('.font-display').first.inner_text() if c.isdigit()))
    before = net()
    nav('Crédits'); t = text()
    ck('le crédit du bien vient d’Immobilier', 'Appartement' in t and '830 €' in t and 'Où part ta prochaine mensualité' in t and 'Modifier dans Immobilier' in t)
    pg.get_by_role('button', name='+ Ajouter un crédit').first.click()
    d = pg.get_by_role('dialog')
    d.get_by_role('button', name='Ajouter le crédit').click(); ck('nom demandé', 'Donne un nom' in d.inner_text())
    d.get_by_label('Nom').fill('Crédit auto'); d.get_by_label('Reste à payer').fill('9200'); d.get_by_label('Mensualité').fill('245'); d.get_by_label('Taux (%)').fill('4,9')
    d.get_by_role('button', name='Ajouter le crédit').click(); pg.wait_for_timeout(500); t = text()
    ck('crédit ajouté', '9 200 €' in t and '245,00 €' in t and '4,9 %' in t and '2 crédits' in t)
    ck('part des revenus', '1 075 €' in t and '36 %' in t and 'sur 3 000 € par mois' in t)
    if SHOT: pg.screenshot(path=f'{SHOT}/credits.png')
    pg.get_by_label('Appartement', exact=True).get_by_role('button', name='Rembourser en avance ou placer').click(); pg.wait_for_timeout(300)
    d = pg.get_by_role('dialog'); d.get_by_label('Montant à rembourser').fill('5000'); pg.wait_for_timeout(300); w = d.inner_text().replace('\u202f', ' ').replace('\u00a0', ' ')
    ck('rembourser ou placer', 'Crédit terminé plus tôt' in w and 'Le point d’équilibre' in w and 'maximum légal' in w and 'dépenses de côté' in w)
    if SHOT: pg.screenshot(path=f'{SHOT}/avance.png')
    d.get_by_label('Frais').fill('0'); pg.wait_for_timeout(200); ck('frais modifiables', 'ton chiffre' in d.inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    nav('Vue d’ensemble'); ck('retiré du patrimoine', abs(before - net() - 9200) <= 1)
    ck('gardé', state()['loans'][0]['remainingCredit'] == 9200)
    nav('Budget'); ck('compté dans le Budget', 'Crédit auto' in text())
    nav('Épargne'); t = text()
    ck('réserve de sécurité', 'paieraient tes dépenses pendant\n' in t and '10 mois' in t and '6 mois × 1 155 €' in t and 'Réserve atteinte' in t)
    if SHOT: pg.screenshot(path=f'{SHOT}/epargne.png')
    pg.get_by_role('button', name='Changer ma réserve').click(); pg.get_by_role('button', name='12 mois').click(); pg.wait_for_timeout(300)
    ck('but changé', 'ta réserve : 12 mois' in text() and 'pour atteindre ta réserve' in text() and state()['reserveMonths'] == 12)
    nav('Crédits'); pg.get_by_label('Plus d’actions pour Crédit auto').click(); pg.get_by_role('menuitem', name='Supprimer le crédit').click(); pg.wait_for_timeout(300)
    ck('supprimé', not state()['loans']); pg.get_by_role('button', name='Annuler').click(); pg.wait_for_timeout(300); ck('annulé', len(state()['loans']) == 1)
    ck('aucune erreur', not err); print(err)
