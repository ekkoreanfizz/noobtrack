import json,os,time
from playwright.sync_api import sync_playwright
res={}; errs=[]
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','release','donnees','noobtrack.json')
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:5173/'); pg.wait_for_timeout(1500)
    pg.get_by_role('button',name='Commencer',exact=False).first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='Ajouter un livret').click(); pg.wait_for_timeout(400); pg.get_by_label('Solde actuel (€)').fill('5000'); pg.get_by_role('button',name='Ajouter le livret').click()
    pg.wait_for_timeout(4500)
    d=json.load(open(F)) if os.path.exists(F) else {}
    res['copie écrite dans donnees/']='fin-tracker-v2' in d and '"balance": 5000' in json.dumps(d['fin-tracker-v2']) if d else False
    pg.get_by_role('button',name='Réglages').first.click(); pg.wait_for_timeout(500)
    res['réglages : copie automatique affichée']='Copie automatique sur ce PC' in norm(pg.inner_text('main')) and 'release/donnees' in pg.inner_text('main')
    ctx.close()
    # navigateur vide : les données reviennent du dossier
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    pg.goto('http://localhost:5173/'); pg.wait_for_timeout(2500)
    t=norm(pg.inner_text('body'))
    res['navigateur vide : données restaurées']='5 000 €' in t and 'Tout ton patrimoine' not in t
    # tout effacer
    pg.get_by_role('button',name='Réglages').first.click(); pg.wait_for_timeout(400)
    pg.get_by_role('button',name='Tout effacer…').click(); pg.get_by_label('Confirmation').fill('EFFACER'); pg.get_by_role('button',name='Tout effacer',exact=True).click(); pg.wait_for_timeout(2500)
    t=norm(pg.inner_text('body'))
    d=json.load(open(F))
    res['tout effacer : accueil et dossier vidé']='Tout ton patrimoine' in t and 'fin-tracker-v2' not in d
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs); b.close()
