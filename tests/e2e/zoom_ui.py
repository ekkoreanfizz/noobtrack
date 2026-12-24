"""Zoom − / + en bas du menu. Usage : zoom_ui.py [largeur hauteur]"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (1440,900)
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}
PAGES=['Vue d’ensemble','Épargne','Investissements','Épargne salariale','Immobilier','Objets de valeur','Marché du jour','Marché de la semaine','Secteurs','Mes titres','Analyser un titre','Ressources','Budget','Fiscalité','Bilan','Réglages']
# Ce qui dépasse à droite de la page (la zone de contenu défile de haut en bas seulement)
WIDE="""()=>{const m=document.querySelector('main'); let e=m, o=0; while(e){o=Math.max(o,e.scrollWidth-e.clientWidth); e=e.parentElement} return o}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':W,'height':H}).new_page()
    pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: r.fulfill(status=503,content_type='application/json',body='{}'))
    seed(pg)
    z=lambda: float(pg.evaluate("document.documentElement.style.zoom"))
    plus=pg.get_by_role('button',name='Agrandir l’affichage'); moins=pg.get_by_role('button',name='Réduire l’affichage'); pct=pg.get_by_role('button',name='revenir à 100 %')
    base=z(); pg.screenshot(path=f'{OUT}/zoom_{W}_100.png')
    plus.click(); plus.click(); res['+ deux fois : 120 %']='120' in pct.inner_text() and abs(z()-base*1.2)<0.011
    pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/zoom_{W}_120.png')
    pg.reload(); pg.wait_for_timeout(700); res['gardé après rechargement']='120' in pct.inner_text() and abs(z()-base*1.2)<0.011
    pct.click(); res['clic sur le % : retour à la normale']=z()==base
    for _ in range(3): moins.click()
    res['− : bloqué à 70 %']=moins.is_disabled() and '70' in pct.inner_text()
    pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/zoom_{W}_70.png')
    base_wide={}
    for v in (100,70,120,130):
        pg.evaluate("v=>localStorage.setItem('noobtrack-zoom',v)",str(v)); pg.evaluate("window.dispatchEvent(new Event('resize'))")
        wide=[]
        for name in PAGES:
            pg.locator('aside').get_by_role('button',name=name).first.click(); pg.wait_for_timeout(180)
            o=pg.evaluate(WIDE)
            if v==100: base_wide[name]=o
            if o>max(1,base_wide[name]): wide.append(f'{name} +{o}'); pg.screenshot(path=f'{OUT}/zoom_{W}_{v}_{PAGES.index(name)}.png')
        if v==100: res['100 % : tout le menu visible']=pg.evaluate("(()=>{const n=document.querySelector('aside nav');return n.scrollHeight<=n.clientHeight||n.scrollHeight-n.clientHeight})()")
        res[f'{v} % : rien ne dépasse']=not wide or wide
        bar=pg.get_by_role('group',name='Taille de l’affichage').bounding_box()
        res[f'{v} % : boutons visibles']=bar['y']+bar['height']<=H
    b.close()
for k,v in res.items(): print('OK' if v is True else 'KO',k,'' if v is True else v)
print('erreurs :',errs[:5])
