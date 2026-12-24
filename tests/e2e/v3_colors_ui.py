import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    seed(pg)
    pg.get_by_role('button',name='Réglages').first.click(); pg.get_by_role('tab',name='Apparence').click(); pg.wait_for_timeout(500)
    pg.get_by_label('Autre… : choisir une couleur').first.fill('#1f6feb'); pg.wait_for_timeout(300)
    brand=pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
    res['principale libre appliquée']=brand=='31 111 235'
    pg.get_by_role('radio',name='Rose').click(); pg.wait_for_timeout(200)
    res['secondaire appliquée']=pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--second').trim()")=='201 112 126'
    pg.locator('text=Couleur secondaire').scroll_into_view_if_needed(); pg.wait_for_timeout(200)
    pg.locator('section',has_text='Apparence').first.screenshot(path='out/couleurs.png')
    pg.evaluate("document.documentElement.classList.add('dark')"); pg.get_by_role('radio',name='Sombre').click(); pg.wait_for_timeout(300)
    d=pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()")
    res['éclaircie en sombre']=d!='31 111 235' and d!=''
    pg.get_by_role('radio',name='Brun').click(); pg.wait_for_timeout(200)
    res['retour à un préréglage']=pg.evaluate("document.documentElement.style.getPropertyValue('--brand')")==''
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
