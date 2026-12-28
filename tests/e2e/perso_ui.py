# « Personnaliser » : panneau à côté de la page, cartes à glisser, interrupteurs, annuler, animations. Données fictives.
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, page_marche
from playwright.sync_api import sync_playwright
errs=[]; res={}
OUT=os.environ.get('OUT','/tmp/perso'); os.makedirs(OUT,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(6000)
    panel=pg.get_by_role('complementary',name='Personnaliser la page')
    rows=lambda: pg.evaluate("[...document.querySelectorAll('[data-row]')].map(r=>r.dataset.row)")
    page=lambda: pg.evaluate("[...document.querySelectorAll('[data-custom]')].map(r=>r.dataset.custom)")
    moving=lambda: pg.evaluate("document.getAnimations().filter(a=>a.playState==='running'&&a.effect.target.closest('[data-custom]')).length")
    def drag(a,to,name=None):
        x=pg.locator(f'[data-row="{a}"]').bounding_box(); y=pg.locator(f'[data-row="{to}"]').bounding_box()
        pg.mouse.move(x['x']+60,x['y']+x['height']/2); pg.mouse.down(); pg.mouse.move(x['x']+62,(x['y']+y['y'])/2+20,steps=6); pg.mouse.move(x['x']+62,y['y']+y['height']/2,steps=6)
        if name: pg.wait_for_timeout(180); pg.screenshot(path=f'{OUT}/{name}.png')
        pg.mouse.up(); pg.wait_for_timeout(190)
    try:
        seed(pg); pg.reload(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Personnaliser').click(); pg.wait_for_timeout(500)
        res['panneau ouvert, toutes les cartes']=panel.count()==1 and len(rows())>=6 and page()==[]
        box=panel.bounding_box(); main=pg.get_by_role('region',name='Patrimoine net').bounding_box()
        res['la page laisse la place']=main['x']+main['width']<=box['x']
        for n in ['Projection','Secteurs · Pays','Évolution détaillée']: panel.get_by_role('switch',name=f'Afficher {n}').click(); pg.wait_for_timeout(60)
        res['apparition animée']=moving()>0
        pg.wait_for_timeout(700); res['3 cartes affichées']=sorted(page())==['evolution','expo','projection']
        r0=rows(); drag('expo','evolution','glisser'); res['page : cartes qui glissent']=moving()>0; pg.wait_for_timeout(900)
        res['ligne déplacée en haut']=rows()[0]=='expo' and page()[0]=='expo' and sorted(rows())==sorted(r0)
        drag('expo',rows()[-1]); pg.wait_for_timeout(700); res['déplacée tout en bas']=rows()[-1]=='expo' and page()[-1]=='expo'
        pg.get_by_role('button',name='Déplacer Secteurs · Pays').focus(); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(500)
        res['clavier : flèche haut']=rows()[-2]=='expo' and pg.evaluate("document.activeElement.getAttribute('aria-label')")=='Déplacer Secteurs · Pays'
        s=panel.get_by_role('switch',name='Afficher Projection'); s.click(); res['interrupteur immédiat']=s.get_attribute('aria-checked')=='false'
        pg.wait_for_timeout(700); res['masquée']='projection' not in page()
        s.click(); pg.wait_for_timeout(40); s.click(); pg.wait_for_timeout(40); s.click(); pg.wait_for_timeout(800)
        res['clics rapides : carte bien là']='projection' in page() and pg.locator('[data-custom=projection] > *').first.evaluate('e=>getComputedStyle(e).opacity')=='1'
        pg.screenshot(path=f'{OUT}/ouvert.png')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300); res['Échap : fermé, place rendue']=panel.count()==0 and pg.evaluate("getComputedStyle(document.getElementById('main-scroll')).paddingRight")=='0px'
        o=page(); pg.reload(); pg.wait_for_timeout(1500); res['gardé après relance']=page()==o
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(400); res['annuler absent sans changement']=panel.get_by_role('button',name='Annuler').count()==0
        panel.get_by_role('switch',name='Afficher Projection').click(); pg.wait_for_timeout(400); panel.get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(600); res['annuler']=page()==o
        panel.get_by_role('button',name='Ordre d’origine').click(); pg.wait_for_timeout(600); res['ordre d’origine']=page()==[]
        panel.get_by_role('button',name='Terminer').click(); pg.wait_for_timeout(200)
        # Investissements : même panneau, zoom de l'appli à 120 %
        pg.get_by_role('button',name='Agrandir').first.click() if pg.get_by_role('button',name='Agrandir').count() else pg.evaluate("localStorage.setItem('noobtrack-zoom','120')")
        pg.reload(); pg.wait_for_timeout(1200); pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(500); r=rows(); drag('pays','secteurs','invest_zoom'); pg.wait_for_timeout(800)
        res['investissements zoomés : Pays avant Secteurs']=r.index('secteurs')<r.index('pays') and rows().index('pays')<rows().index('secteurs') and page().index('pays')<page().index('secteurs')
        pg.locator('aside nav button').first.click(); pg.wait_for_timeout(500); res['changer de page ferme le panneau']=panel.count()==0
        # Windows réglé sans animations
        q=b.new_context(viewport={'width':1440,'height':900},reduced_motion='reduce').new_page(); seed(q); q.reload(); q.wait_for_timeout(1200)
        q.get_by_role('button',name='Personnaliser').click(); q.get_by_role('switch',name='Afficher Projection').click(); q.wait_for_timeout(100)
        res['sans animation si Windows le demande']=q.locator('[data-custom=projection]').count()==1 and q.evaluate("document.getAnimations().filter(a=>a.playState==='running').length")==0
    except Exception as e: errs.append('exception '+str(e)[:500])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
