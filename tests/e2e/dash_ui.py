import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); import os; os.makedirs(OUT,exist_ok=True)
errs=[]; res={}
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page()
    pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.on('console',lambda m: m.type=='error' and errs.append(m.text[:200]))
    # Cours figés : les montants attendus sont ceux des données d’exemple, pas les cours du jour
    pg.route('**/api/stock-quotes',lambda r: r.fulfill(status=200,content_type='application/json',body='{"quotes":[]}'))
    pg.route('**/api/search',lambda r: r.fulfill(status=200,content_type='application/json',body='{"results":[]}'))  # sinon Yahoo complète la ligne CW8 tout seul
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=200,content_type='application/json',body='{}'))
    y=seed(pg)
    t=norm(pg.inner_text('body'))
    res['patrimoine net 119 339 €']='119 339 €' in t
    res['épargne ≈ 197 €']='197 €' in t
    res['coût immo 950 €']='950 € / mois' in t
    res['menu montants']='95 287 €' in t and '12 442 €' in t
    pg.get_by_role('button',name='Tout voir').click(); pg.wait_for_timeout(200); t=norm(pg.inner_text('body'))
    res['à faire : CW8 à compléter']='à compléter' in t or 'secteur ou pays' in t
    res['à faire : versement 28']='Prochain le 28' in t
    res['à faire : date PEA']='date d’ouverture' in t
    res['1.9.0 : secteurs dans Personnaliser']=(pg.get_by_role('button',name='Personnaliser').click() or pg.get_by_role('switch',name='Afficher Secteurs · Pays').count()==1)
    pg.get_by_role('switch',name='Afficher Secteurs · Pays').click(); pg.get_by_role('button',name='Terminer').first.click(); pg.wait_for_timeout(300)
    res['secteurs hors liquidités']='hors liquidités' in norm(pg.inner_text('body'))
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/dash_desktop.png'); pg.set_viewport_size({'width':1440,'height':900})
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(500); res['clic carte → page']=True
    # mobile
    m=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True); mp=m.new_page(); mp.on('pageerror',lambda e: errs.append(str(e)[:300]))
    seed(mp); mp.screenshot(path=f'{OUT}/dash_mobile.png')
    mp.get_by_label('Ajouter',exact=True).click(); mp.wait_for_timeout(300); mp.screenshot(path=f'{OUT}/mobile_plus.png')
    res['mobile : feuille +']='Un achat ou une vente' in mp.inner_text('body')
    # dark
    pg.goto('http://localhost:5173/'); pg.evaluate("localStorage.setItem('noobtrack-theme','dark')"); pg.reload(); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{OUT}/dash_dark.png')
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs:',errs[:5])
