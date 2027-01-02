"""Aucun montant ne sort de sa case, n'est coupé ou recouvert : toutes les pages et leurs onglets, avec de grands montants inventés."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from debords import big_state,scan,snapshots
from playwright.sync_api import sync_playwright
PAGES=['Vue d’ensemble','Épargne','Investissements','Épargne salariale','Immobilier','Crédits','Objets de valeur','Marché','Secteurs','Mes titres','Ressources','Budget','Fiscalité','Avenir','Bilan','Réglages']
SIZES=[(1440,900,'100',10),(1280,720,'130',1)]  # largeur, hauteur, zoom du menu, taille des montants
errs=[]
def dividendes(r,y):
    # Des dividendes pas encore notés sur chaque ligne : sans eux, « N dividendes à ajouter » ne s'affiche jamais ici.
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[{'date':f'{y}-{m:02d}-15','amount':0.5} for m in range(6,13)],'splits':[]} for t in json.loads(r.request.post_data or '{}').get('tickers',[])}}))
def visit(p,W,H,zoom,k):
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':W,'height':H}); pg.set_default_timeout(20000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); y=seed(pg); pg.route('**/api/dividends',lambda r: dividendes(r,y))
    st=big_state(json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")),y,k)
    pg.evaluate("([s,n,z])=>{localStorage.setItem('fin-tracker-v2',s);localStorage.setItem('networth-snapshots-v1',n);localStorage.setItem('noobtrack-zoom',z)}",[json.dumps(st),json.dumps(snapshots(y,k)),zoom])
    pg.reload(); pg.locator('aside').wait_for(); pg.wait_for_timeout(800)
    for n in PAGES:
        pg.locator('aside button').filter(has=pg.locator(f'span:text-is("{n}")')).first.click(); pg.wait_for_function("n=>document.querySelector('main h1,main h2')?.innerText.trim()===n",arg=n); pg.wait_for_timeout(700); found=[]
        for i in range(max(1,pg.locator('main [role=tab]').count())):
            if i: pg.locator('main [role=tab]').nth(i).click(); pg.wait_for_timeout(500)
            if n=='Investissements' and not i: pg.get_by_role('button',name='Performance détaillée').click(); pg.get_by_role('button',name='à ajouter ›').first.wait_for(); pg.wait_for_timeout(700)
            found+=[f for f in scan(pg) if f['kind']!='touche presque le bord']
        print('KO ' if found else 'OK ',f'{n} · {W}×{H}, zoom {zoom} %, montants ×{k}',found[:4] or '')
    b.close()
with sync_playwright() as p:
    for s in SIZES: visit(p,*s)
    print('KO ' if errs else 'OK ','aucune erreur de page',errs[:3])
