import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def quotes(route):
    body=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':None,'currency':'EUR','name':None} for t in (body.get('tickers') or [])]}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes', quotes); pg.route('**/api/justetf**', lambda r: r.fulfill(status=404,body=''))
    seed(pg)
    pg.get_by_role('button',name='Investissements').first.click()
    pg.wait_for_function("document.querySelector('main') && document.querySelector('main').innerText.includes('Secteurs')", timeout=10000); pg.wait_for_timeout(500)
    g=pg.get_by_role('radiogroup',name='Secteurs et pays de')
    res['pastilles visibles (ETF et actions)']=g.count()==1
    main=lambda: norm(pg.inner_text('main'))
    res['pas de carte Composition (actions et liquidités seulement)']=pg.get_by_role('region',name='Composition').count()==0
    res['Tout par défaut']=g.get_by_role('radio',name='Tout').get_attribute('aria-checked')=='true'
    g.get_by_role('radio',name='Actions').click(); pg.wait_for_timeout(300)
    t=main()
    res['actions : sous-titre']='les actions (hors ETF et fonds)' in t
    pays=norm(pg.locator('section:has(h2:text-matches("^Pays"))').first.inner_text())
    res['actions : pays des actions seulement (France, Pays-Bas)']='France' in pays and 'Pays-Bas' in pays and 'États-Unis' not in pays
    pg.screenshot(path=os.path.join(OUT,'expo_actions.png'),full_page=True)
    g.get_by_role('radio',name='ETF et fonds').click(); pg.wait_for_timeout(300)
    res['ETF : sous-titre']='les ETF et fonds' in main()
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(800)  # refonte : le filtre des lignes est dans la vue d’un compte
    f=pg.get_by_role('radiogroup',name='Filtrer')
    res['filtre des lignes à part (Tout)']=f.get_by_role('radio',name='Tout').get_attribute('aria-checked')=='true'
    res['secteurs et pays repliés dans un compte']=g.count()==0; pg.get_by_role('button',name='Secteurs et pays du PEA').click(); g.wait_for()
    f.get_by_role('radio',name='Actions').click(); pg.wait_for_timeout(300)
    res['filtrer les lignes ne change pas les secteurs']=g.get_by_role('radio',name='ETF et fonds').get_attribute('aria-checked')=='true'
    pg.get_by_role('button',name='‹ Tous les comptes').click(); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(500); pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(800)
    res['choix gardé']=pg.get_by_role('radiogroup',name='Secteurs et pays de').get_by_role('radio',name='ETF et fonds').get_attribute('aria-checked')=='true'
    pg.get_by_role('radiogroup',name='Secteurs et pays de').get_by_role('radio',name='Tout').click()
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK' if v else 'KO',k)
    if errs: print(errs)
    b.close()
