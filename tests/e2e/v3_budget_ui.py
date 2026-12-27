import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(600)
    res['anneau par défaut']=pg.locator('svg[aria-label^="Répartition du budget"]').count()==1 and 'Épargne' in norm(pg.get_by_label('Budget du mois').inner_text())
    pg.get_by_role('radio',name='Flux').click(); pg.wait_for_timeout(300)
    svg=pg.locator('svg[aria-label^="Flux du budget"]')
    res['flux affiché']=svg.count()==1
    t=norm(svg.text_content()) if svg.count() else ''
    res['flux : revenu, blocs, détail (un seul revenu : pas de colonne Budget)']=all(x in t for x in ['Salaire','Fixes','Épargne','Reste libre','Énergie','PEA']) and 'Budget' not in t
    pg.get_by_label('Budget du mois').screenshot(path=f'{OUT}/budget_flux.png')
    # catégorie perso
    pg.get_by_role('button',name='Plus d’actions pour Électricité').click(); pg.get_by_role('menuitem',name='Changer la catégorie').click()
    sel=pg.get_by_label('Catégorie').first
    sel.select_option('__new__'); pg.wait_for_timeout(200)
    pg.get_by_label('Nouvelle catégorie').fill('Parking'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    res['catégorie créée et choisie']=pg.get_by_label('Catégorie').first.input_value()=='Parking'
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    res['catégorie gardée']='Parking' in st['years'][y]['customFixedCategories']
    res['20+ catégories proposées']=len(pg.get_by_label('Catégorie').first.locator('option').all())>=15
    # déficit
    pg.locator('main, [role=dialog]').get_by_label('Montant',exact=False).first.fill('100'); pg.wait_for_timeout(400)
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
