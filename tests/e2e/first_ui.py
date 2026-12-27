import json,sys,os
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.goto('http://localhost:5173/'); pg.wait_for_timeout(300)
    for _ in range(3):  # une écriture en attente de la page précédente peut passer après clear() : on rejoue
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800)
        if pg.get_by_role('button',name='Commencer',exact=False).count(): break
    t=norm(pg.inner_text('body'))
    res['accueil']='Tout ton patrimoine, au même endroit.' in t and 'Voir un exemple' in t
    pg.screenshot(path=f'{OUT}/accueil.png')
    pg.get_by_role('button',name='Commencer',exact=False).first.click(); pg.wait_for_timeout(600)
    t=norm(pg.inner_text('main'))
    res['premiers pas affichés']='Premiers pas' in t and '4 étapes · environ 10 minutes' in t
    pg.screenshot(path=f'{OUT}/premiers_pas.png')
    # étape 1 : livret
    pg.get_by_role('button',name='Ajouter un livret').click(); f=pg.get_by_role('button',name='Ajouter le livret'); f.first.wait_for()
    res['formulaire livret ouvert']=f.count()==1
    pg.get_by_label('Solde actuel (€)').fill('5000'); pg.get_by_role('button',name='Ajouter le livret').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('main'))
    res['étape 1 faite']='Fait · 1 livret ajouté' in t and '1 sur 4 faites' in t
    # étape 2 : compte
    pg.get_by_role('button',name='Ajouter un compte').click(); f=pg.get_by_role('button',name='Créer le compte'); f.first.wait_for()
    res['formulaire compte ouvert']=f.count()==1
    pg.get_by_label('Nom').fill('PEA'); pg.get_by_role('button',name='Créer le compte').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(300)
    # étape 4 : bien
    pg.get_by_role('button',name='Ajouter un bien').click(); f=pg.get_by_role('dialog').get_by_role('button',name='Investissement locatif'); f.first.wait_for()
    res['formulaire bien ouvert']=f.count()==1
    pg.get_by_role('button',name='Annuler').last.click(); pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(300)
    # étape 3 : budget
    pg.get_by_role('button',name='Faire mon budget').click(); pg.wait_for_timeout(400)
    res['budget ouvert']=pg.locator('main h1').inner_text()=='Budget'
    # + mobile : dépense
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='Ajouter',exact=True).last.click(); pg.wait_for_timeout(300)
    btns=[x for x in pg.get_by_role('button').all_inner_texts() if 'Une dépense' in x]
    if btns: pg.get_by_role('button',name=btns[0].split('\n')[0]).click()
    pg.wait_for_timeout(400)
    res['« + » dépense : ligne ajoutée']=pg.locator('input[aria-label="Nom"]:focus').count()==1
    pg.set_viewport_size({'width':1440,'height':900})
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['il ne reste que l’immobilier, facultatif : plus de guide']='Premiers pas' not in t
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][str(st['currentYear'])]
    for k in ('incomeSources','budgetExpenses','budgetSavings'): s[k]=[]
    s['budgetMonths']={}; pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",json.dumps(st)); pg.reload(); pg.wait_for_timeout(1200)
    res['2 sur 4']='2 sur 4 faites' in norm(pg.inner_text('main'))
    pg.get_by_role('button',name='masquer ce guide').click(); pg.wait_for_timeout(200)
    res['guide masqué']='Premiers pas' not in norm(pg.inner_text('main'))
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
