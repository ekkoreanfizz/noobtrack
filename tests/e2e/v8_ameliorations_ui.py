import os,sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    y=int(seed(pg))
    # Une année archivée (2025) à côté de l'année en cours : le Bilan doit proposer de la choisir.
    pg.evaluate("""()=>{const k='fin-tracker-v2';const m=JSON.parse(localStorage.getItem(k));const cur=m.years[m.currentYear];m.years[m.currentYear-1]={...cur,budgetMonths:{}};localStorage.setItem(k,JSON.stringify(m));}""")
    pg.reload(); pg.wait_for_timeout(1500)
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Bilan")')).click(); pg.wait_for_timeout(1500)
    sel=pg.get_by_label('Année du bilan')
    res['bilan : choix de l’année affiché']=sel.is_visible()
    sel.select_option(str(y-1)); pg.wait_for_timeout(600)
    t=norm(pg.inner_text('main')); res['bilan : décembre de l’année passée']=f'Décembre {y-1}' in t
    pg.locator('main').screenshot(path='out/v8_bilan_annee_passee.png')
    sel.select_option(str(y)); pg.wait_for_timeout(400)
    res['bilan : retour à l’année en cours']=str(y) in norm(pg.inner_text('main'))
    # Mémoire pleine : le navigateur refuse d'enregistrer → bandeau d'alerte, puis il disparaît quand ça remarche.
    pg.evaluate("""()=>{window.__orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='fin-tracker-v2')throw new DOMException('full','QuotaExceededError');return window.__orig.call(this,k,v);};}""")
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Budget")')).click(); pg.wait_for_timeout(1200)
    pg.locator('main input[type="text"], main input:not([type])').first.fill('Test mémoire'); pg.wait_for_timeout(800)
    res['mémoire pleine : alerte']=pg.get_by_text('Tes dernières modifications ne sont pas enregistrées').is_visible()
    pg.screenshot(path='out/v8_memoire_pleine.png', clip={'x':0,'y':0,'width':1300,'height':300})
    pg.evaluate("()=>{Storage.prototype.setItem=window.__orig;}")
    pg.locator('main input[type="text"], main input:not([type])').first.fill('Test mémoire 2'); pg.wait_for_timeout(800)
    res['mémoire revenue : alerte partie']=not pg.get_by_text('Tes dernières modifications ne sont pas enregistrées').is_visible()
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    print('erreurs',errs); b.close()
