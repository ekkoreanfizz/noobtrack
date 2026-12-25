import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; calls=[]
NOTES='- Nouveauté A\n- Nouveauté B\n\nSHA-256 : '+'a'*64
dossier={'data':None,'folder':'C:/test/donnees','savedAt':None}; MDP='cheval lampe orange'
def donnees(route):
    if route.request.method=='GET': route.fulfill(status=200,content_type='application/json',body=json.dumps(dossier))
    else:
        dossier.update(data=json.loads(route.request.post_data)['data'],savedAt=(dossier['savedAt'] or 0)+1)
        route.fulfill(status=200,content_type='application/json',body=json.dumps({'ok':True,'at':dossier['savedAt']}))
def update(route):
    calls.append(1)
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'current':'1.0.0','latest':'9.9.9','available':True,'notes':'- Nouveauté A\n- Nouveauté B'}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/update', update); seed(pg); pg.route('**/api/donnees', donnees); pg.reload()
    # Avec un dossier « donnees » (Noobtrack.exe), l'appli demande d'abord un mot de passe.
    champ=pg.get_by_label('Mot de passe',exact=True); champ.fill(MDP); pg.get_by_label('Encore une fois').fill(MDP); pg.get_by_role('button',name='Continuer').click()
    pg.get_by_label('Je l’ai notée ailleurs').check(); pg.get_by_role('button',name='Protéger mes données').click(); pg.wait_for_timeout(5000)
    t=pg.inner_text('body')
    res['bandeau au lancement']='Noobitracker 9.9.9 est disponible' in t
    box=pg.get_by_role('status').filter(has_text='9.9.9').bounding_box()
    res['bandeau visible en haut de la page d’accueil']=box is not None and box['y']<200
    pg.get_by_role('button',name='Voir les nouveautés').click(); pg.wait_for_timeout(200)
    t=pg.inner_text('body'); res['nouveautés affichées']='Nouveauté A' in t and 'Nouveauté B' in t
    pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','maj_bandeau.png'))
    pg.get_by_role('button',name='Plus tard').click(); pg.wait_for_timeout(200)
    res['plus tard : masqué']='9.9.9 est disponible' not in pg.inner_text('body')
    n=len(calls); pg.reload(); champ.fill(MDP); pg.keyboard.press('Enter'); pg.wait_for_timeout(5000)
    res['relancé : redemandé et réaffiché (pas une fois par jour)']=len(calls)>n and '9.9.9 est disponible' in pg.inner_text('body')
    # Téléchargement coupé : le motif s'affiche, avec de quoi réessayer
    pg.route('**/api/update', lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'ok':False,'error':'le téléchargement s’est interrompu. Vérifie ta connexion, puis réessaie'})) if r.request.method=='POST' else update(r))
    pg.get_by_role('button',name='Installer',exact=True).click(); pg.get_by_role('button',name='Réessayer',exact=True).wait_for()
    res['coupée : motif et « Réessayer »']='Pas installée : le téléchargement s’est interrompu. Vérifie ta connexion, puis réessaie.' in pg.inner_text('body') and 'Installation…' not in pg.inner_text('body')
    pg.route('**/api/update', lambda r: r.abort() if r.request.method=='POST' else update(r)); pg.get_by_role('button',name='Réessayer',exact=True).click(); pg.get_by_text('l’appli ne répond plus').wait_for()
    res['appli arrêtée pendant la mise à jour : dit aussi']=True
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    b.close()
