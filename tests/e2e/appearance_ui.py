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
    pg.get_by_role('tab',name='Général').click(); pg.wait_for_timeout(200)
    pg.get_by_role('switch',name='Montants dans le menu').click(); pg.wait_for_timeout(200)
    res['montants du menu cachés']='€' not in pg.locator('aside').inner_text()
    pg.get_by_label('Page au démarrage').select_option('budget'); pg.get_by_role('tab',name='Apparence').click()
    pg.get_by_role('button',name='Revenir aux réglages d’origine').click(); pg.wait_for_timeout(200); res['origine : couleur remise, page et montants gardés']=not pg.evaluate("document.documentElement.classList.contains('accent-foret')") and '€' not in pg.locator('aside').inner_text(); pg.get_by_role('radio',name='Forêt').click(); loc=pg.get_by_role('heading',name='Apparence'); loc.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/apparence.png')
    pg.reload(); pg.wait_for_timeout(1200)
    res['démarrage sur Budget + réglages gardés']=pg.locator('[aria-current=page]').first.inner_text().strip().startswith('Budget') and pg.evaluate("document.documentElement.classList.contains('accent-foret')")
    pg.get_by_role('switch',name='Montants dans le menu').count()
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/dash_foret_discret.png')
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs:',errs)
