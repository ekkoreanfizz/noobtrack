"""Réglages › Apparence : les montants du menu disparaissent, sans flou ni œil, et le reste de l'appli ne change pas. Données inventées."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); errs=[]
def ok(good,what,seen=''): print('OK ' if good else 'KO ',what,'' if good else seen)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(20000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); seed(pg); pg.reload(); menu=pg.locator('aside').first; menu.wait_for()
    pg.locator('main h1').first.wait_for(); pg.wait_for_timeout(600); euros=lambda: '€' in menu.inner_text(); ok(euros(),'montants dans le menu au départ'); pg.screenshot(path=f'{OUT}/cacher_avant.png')
    ok(not menu.get_by_role('button',name='montants').count(),'pas d’œil dans le menu')
    pg.get_by_role('button',name='Réglages').first.click(); pg.get_by_role('tab',name='Apparence').click(); s=pg.get_by_role('switch',name='Montants dans le menu'); s.click(); pg.wait_for_timeout(200)
    ok(not euros(),'réglage éteint : ils disparaissent',menu.inner_text()); s.scroll_into_view_if_needed(); pg.screenshot(path=f'{OUT}/cacher_reglage.png')
    home=lambda: (menu.get_by_role('button',name='Vue d’ensemble').click(), pg.locator('main h1').first.wait_for(), pg.wait_for_timeout(600))
    home(); ok(not euros() and '€' in pg.locator('main').inner_text(),'les pages gardent leurs montants'); pg.screenshot(path=f'{OUT}/cacher_apres.png')
    ok(not pg.evaluate("[...document.querySelectorAll('main *, aside *')].some(e=>getComputedStyle(e).filter.includes('blur'))"),'rien de flou')
    # Settings left by the eye of 1.9.34.
    for old,shown in (({'discreet':True},False),({'discreet':True,'hideIn':['menu']},False),({'discreet':True,'hideIn':['home']},True),({'discreet':False,'hideIn':['menu']},True)):
        pg.evaluate("v=>localStorage.setItem('noobtrack-appearance',v)",json.dumps(old)); pg.reload(); menu.wait_for(); pg.wait_for_timeout(500); ok(euros()==shown,f'ancien réglage {old}')
    ok(not errs,'aucune erreur de page',errs[:3]); b.close()
