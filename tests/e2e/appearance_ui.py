import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    seed(pg)
    pg.get_by_role('button',name='Réglages').first.click(); pg.get_by_role('tab',name='Apparence').click(); pg.wait_for_timeout(300)
    pg.get_by_role('radio',name='Forêt').click(); pg.wait_for_timeout(200)
    res['accent forêt appliqué']=pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")=='47 93 70'
    pg.get_by_role('radio',name='Grande').click(); pg.wait_for_timeout(200)
    res['texte grand 17.5px']=pg.evaluate("document.documentElement.style.fontSize")=='17.5px'
    pg.get_by_role('switch',name='Cacher les montants').click(); pg.wait_for_timeout(200)
    res['montants cachés']=pg.evaluate("document.documentElement.classList.contains('discreet')")
    pg.get_by_label('Page au démarrage') if False else None
    pg.locator('select').filter(has=pg.locator('option',has_text='Investissements')).last.select_option('budget')
    loc=pg.get_by_role('heading',name='Apparence'); loc.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/apparence.png')
    pg.reload(); pg.wait_for_timeout(1200)
    res['démarrage sur Budget + réglages gardés']=pg.locator('[aria-current=page]').first.inner_text().strip().startswith('Budget') and pg.evaluate("document.documentElement.classList.contains('accent-foret')")
    pg.get_by_role('switch',name='Cacher les montants').count()
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/dash_foret_discret.png')
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs:',errs)
