import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def net(pg): return norm(pg.locator('section[aria-label="Patrimoine net"] .font-display').first.inner_text())
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}, locale='fr-FR')
    pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{}'))
    seed(pg)
    before=net(pg)
    pg.get_by_role('button',name='Objets de valeur').first.click(); pg.wait_for_timeout(600)
    res['page vide : message utile']='Aucun objet pour l’instant' in pg.inner_text('body')
    pg.get_by_role('button',name='+ Ajouter un objet').first.click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog')
    d.get_by_role('button',name='Ajouter').click(); pg.wait_for_timeout(200)
    res['nom obligatoire']='Donne un nom' in d.inner_text()
    d.get_by_label('Nom').fill('Cartes Pokémon – display scellé')
    d.get_by_label('Prix payé').click(); pg.keyboard.type('320,50')
    d.get_by_label('Valeur estimée').click(); pg.keyboard.type('540')
    d.get_by_label('Acheté en').fill('2024-03')
    d.get_by_role('button',name='Ajouter').click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('main') if pg.locator('main').count() else pg.inner_text('body'))
    res['objet dans la liste']='Cartes Pokémon – display scellé' in t and '540 €' in t
    res['payé avec virgule']='321 €' in t or '320 €' in t
    res['plus-value affichée']='+219 €' in t or '+220 €' in t
    pg.screenshot(path=os.path.join(OUT,'objets.png'))
    # Mise à jour de l'estimation par clic sur la valeur
    pg.get_by_role('button',name='540 €',exact=True).click(); pg.wait_for_timeout(300)
    e=pg.get_by_role('dialog'); e.get_by_label('Valeur estimée').click(); pg.keyboard.press('Control+a'); pg.keyboard.type('600')
    res['historique visible']=e.locator('[data-testid="historique-estimations"]').count()==1
    e.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(300)
    res['nouvelle estimation']='600 €' in norm(pg.inner_text('body'))
    # Patrimoine net de la Vue d'ensemble
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(700)
    tb=norm(pg.inner_text('body'))
    res['vue d’ensemble : part « Objets de valeur »']='Objets de valeur' in tb
    res['patrimoine net augmenté']=net(pg)!=before
    # Suppression puis annulation
    pg.get_by_role('button',name='Objets de valeur').first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='Plus d’actions pour Cartes',exact=False).click(); pg.get_by_role('menuitem',name='Supprimer l’objet').click()
    pg.get_by_role('dialog').get_by_role('button',name='Supprimer').click(); pg.wait_for_timeout(300)
    res['supprimé']='Aucun objet' in pg.inner_text('body')
    pg.get_by_role('status').get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(300)
    res['annuler remet l’objet']='Cartes Pokémon' in pg.inner_text('body')
    # Import d'un tableau Excel (fictif)
    pg.get_by_role('button',name='Importer un tableau').first.click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog')
    d.locator('[data-testid="import-fichier"]').set_input_files(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','logic','fixtures','objets_exemple.xlsx'))
    pg.wait_for_timeout(600)
    res['import : aperçu de 2 lignes']=d.locator('[data-testid="import-apercu"] tbody tr').count()==2
    pg.screenshot(path=os.path.join(OUT,'objets_import.png'))
    d.get_by_role('button',name='Importer 2 lignes').click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('body'))
    res['import : objets ajoutés avec quantité']='Coffret test A & B' in t and '×2' in t and '151 €' in t
    res['import : message']='2 lignes ajoutées' in t
    pg.screenshot(path=os.path.join(OUT,'objets_apres_import.png'))
    # Quantité dans le formulaire
    pg.get_by_role('button',name='Plus d’actions pour Coffret test',exact=False).click(); pg.get_by_role('menuitem',name='Modifier').click()
    f=pg.get_by_role('dialog'); f.get_by_label('Quantité').fill('3'); pg.wait_for_timeout(100)
    res['formulaire : total pour 3']='227' in norm(f.inner_text()) or '226' in norm(f.inner_text())
    f.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(300)
    res['quantité modifiée']='×3' in pg.inner_text('body')
    # Tri par colonne
    def names(): return [n.strip() for n in pg.locator('tbody tr td:first-child div.font-medium').all_inner_texts()]
    pg.get_by_role('button',name='Objet',exact=True).click(); pg.wait_for_timeout(200)
    n1=names(); res['tri : nom A→Z']=n1==sorted(n1,key=lambda x:x.lower())
    pg.get_by_role('button',name='Objet',exact=True).click(); pg.wait_for_timeout(200)
    res['tri : nom Z→A (2e clic)']=names()==n1[::-1]
    pg.get_by_role('button',name='Valeur estimée',exact=True).click(); pg.wait_for_timeout(200)
    vals=[int(norm(x).replace(' ','').replace('€','')) for x in pg.locator('tbody tr td:nth-child(4) button').all_inner_texts()]
    res['tri : valeur décroissante']=vals==sorted(vals,reverse=True)
    pg.reload(); pg.wait_for_timeout(800)
    if pg.get_by_role('button',name='Importer un tableau').count()==0: pg.get_by_role('button',name='Objets de valeur').first.click(); pg.wait_for_timeout(600)
    vals2=[int(norm(x).replace(' ','').replace('€','')) for x in pg.locator('tbody tr td:nth-child(4) button').all_inner_texts()]
    res['tri gardé après rechargement']=vals2==vals
    # Pastilles de catégorie
    res['pas de pastilles avec une seule catégorie']=pg.get_by_role('radiogroup',name='Catégorie affichée').count()==0
    pg.get_by_role('button',name='+ Ajouter un objet').first.click(); pg.wait_for_timeout(300)
    f=pg.get_by_role('dialog'); f.get_by_label('Nom').fill('Montre test'); f.get_by_role('radio',name='Montre').click()
    f.get_by_label('Valeur estimée').click(); pg.keyboard.type('900'); f.get_by_role('button',name='Ajouter').click(); pg.wait_for_timeout(300)
    g=pg.get_by_role('radiogroup',name='Catégorie affichée')
    res['pastilles affichées']=g.count()==1 and 'Collection' in g.inner_text() and 'Montre' in g.inner_text()
    g.get_by_role('radio',name='Montre').click(); pg.wait_for_timeout(200)
    res['filtre : seulement la montre']=names()==['Montre test'] and 'Total Montre' in pg.inner_text('body')
    pg.screenshot(path=os.path.join(OUT,'objets_filtre.png'))
    g.get_by_role('radio',name='Toutes').click(); pg.wait_for_timeout(200)
    res['filtre : toutes']=len(names())==4
    pg.screenshot(path=os.path.join(OUT,'objets_tri.png'))
    res['aucune erreur']=not errs
for k,v in res.items(): print('OK' if v else 'KO',k)
if errs: print(errs[:3])
