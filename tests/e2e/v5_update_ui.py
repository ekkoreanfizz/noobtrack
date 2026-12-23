import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; calls=[]
NOTES='- Nouveauté A\n- Nouveauté B\n\nSHA-256 : '+'a'*64
def donnees(route):
    if route.request.method=='GET': route.fulfill(status=200,content_type='application/json',body=json.dumps({'data':None,'folder':'C:/test/donnees'}))
    else: route.fulfill(status=200,content_type='application/json',body='{"ok":true}')
def update(route):
    calls.append(1)
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'current':'1.0.0','latest':'9.9.9','available':True,'notes':'- Nouveauté A\n- Nouveauté B'}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/donnees', donnees); pg.route('**/api/update', update)
    seed(pg); pg.reload(); pg.wait_for_timeout(4500)
    t=pg.inner_text('body')
    res['bandeau au lancement']='Noobitracker 9.9.9 est disponible' in t
    box=pg.get_by_role('status').filter(has_text='9.9.9').bounding_box()
    res['bandeau visible en haut de la page d’accueil']=box is not None and box['y']<200
    pg.get_by_role('button',name='Voir les nouveautés').click(); pg.wait_for_timeout(200)
    t=pg.inner_text('body'); res['nouveautés affichées']='Nouveauté A' in t and 'Nouveauté B' in t
    pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','maj_bandeau.png'))
    pg.get_by_role('button',name='Plus tard').click(); pg.wait_for_timeout(200)
    res['plus tard : masqué']='9.9.9 est disponible' not in pg.inner_text('body')
    n=len(calls); pg.reload(); pg.wait_for_timeout(4500)
    res['relancé : redemandé et réaffiché (pas une fois par jour)']=len(calls)>n and '9.9.9 est disponible' in pg.inner_text('body')
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    b.close()
