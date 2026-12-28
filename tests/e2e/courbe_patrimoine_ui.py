"""Vue d'ensemble : un bien ajouté le premier mois ne cache pas les jours d'avant, et quelques euros ne font pas une pente. Données inventées."""
import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
D=lambda n:(datetime.date.today()-datetime.timedelta(days=n)).isoformat()
errs=[]; res={}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/opt/pw-browsers/chromium'),args=['--no-sandbox']); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(20000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); seed(pg)
    hero=pg.get_by_role('region',name='Patrimoine net')
    # Ce que l'appli enregistre elle-même aujourd'hui, avec son bien immobilier.
    now=json.loads(pg.evaluate("localStorage.getItem('networth-snapshots-v1')"))[-1]; home=now['realEstate']
    line=json.loads(pg.evaluate("localStorage.getItem('portfolio-snapshots-v1')"))[-1]
    def load(moves,typed):
        nw=[]; pf=[]
        for n,dv in moves:
            e=0 if n>=typed else home
            nw.append({**now,'date':D(n),'realEstate':e,'investments':round(now['investments']+dv,2),'total':round(now['total']-home+e+dv,2)}); pf.append({**line,'date':D(n),'value':round(line['value']+dv,2)})
        pg.evaluate("([a,b])=>{localStorage.setItem('networth-snapshots-v1',a);localStorage.setItem('portfolio-snapshots-v1',b)}",[json.dumps(nw),json.dumps(pf)]); pg.reload(); hero.locator('path.recharts-area-curve').wait_for(state='attached'); pg.wait_for_timeout(500)
        return ' '.join(hero.inner_text().split())
    res['le bien fait bien sauter le total de plus de 10 %']=home>0.12*now['total']
    t=load([(12,-620),(11,-540),(9,-700),(8,-390),(5,-450),(3,-120),(2,-260),(1,0),(0,0)],2); print(t)
    d=int(D(12)[8:]); res['bien ajouté : la courbe part du premier jour']=f'depuis le {d} ' in t and '1 sem.' in t
    res['ni « Plus haut » ni « Plus bas »']='Plus haut' not in t and 'Plus bas' not in t
    res['bien ajouté : pas compté comme une hausse']='€' not in t.split('Évolution')[1].split('Tout')[0] or '+620 €' in t
    box=hero.locator('.recharts-wrapper').bounding_box(); pg.mouse.move(box['x']+box['width']*.13,box['y']+60)
    res['bulle : ajouts compris']=hero.get_by_text('Patrimoine net, ajouts compris').count()==1
    pg.mouse.move(5,5); pg.wait_for_timeout(300); hero.screenshot(path=f'{OUT}/courbe_patrimoine.png'); pg.screenshot(path=f'{OUT}/courbe_page.png')
    t=load([(1,-1),(0,0)],9); print(t)
    ys=[float(s.split(',')[1]) for s in hero.locator('path.recharts-area-curve').get_attribute('d').replace('C',' ').replace('L',' ').replace('M','').split() if ',' in s and s.count(',')==1]
    h=hero.locator('.recharts-wrapper').bounding_box()['height']
    res['1 € d’écart : courbe presque plate']=bool(ys) and max(ys)-min(ys)<0.1*h
    t=load([(1,0),(0,0)],9); res['0 € : sans flèche']='▲' not in t and '▼' not in t and '0 € depuis' in t; print(t)
    hero.screenshot(path=f'{OUT}/courbe_plate.png')
    # Biens d'essai saisis hier, effacés aujourd'hui par le menu de la page : la courbe ne garde aucune bosse.
    load([(12,-620),(8,-390),(5,-450),(3,-120),(1,0),(0,0)],2)
    pg.locator('aside button').filter(has=pg.locator('span:text-is("Immobilier")')).first.click()
    pg.get_by_role('button',name='Plus d’actions pour').first.wait_for()
    while pg.get_by_role('button',name='Plus d’actions pour').count():
        pg.get_by_role('button',name='Plus d’actions pour').first.click(); pg.get_by_role('menuitem',name='Supprimer le bien').click()
        pg.get_by_role('button',name='Supprimer',exact=True).click(); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(800); pg.locator('aside button').filter(has=pg.locator('span:text-is("Vue d’ensemble")')).first.click(); hero.locator('path.recharts-area-curve').wait_for(state='attached'); pg.wait_for_timeout(500)
    t=' '.join(hero.inner_text().split()); print(t); hero.screenshot(path=f'{OUT}/courbe_sans_bien.png')
    snaps=json.loads(pg.evaluate("localStorage.getItem('networth-snapshots-v1')"))
    res['bien effacé : jours enregistrés intacts, hier garde son vrai total']=len(snaps)==6 and snaps[-2]['realEstate']==home and snaps[-1]['realEstate']==0
    res['bien effacé : la courbe part du premier jour, sans fausse chute']=f'depuis le {d} ' in t and 'Immobilier' not in t and '−' not in t
    b.close()
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs',errs)
