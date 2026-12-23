# 1.5.0 : « Où va l'argent », « La vidéo du vendredi », « Mes lectures » sur la vue d'ensemble. Données fictives.
import json, os, datetime, math
from playwright.sync_api import sync_playwright
from seed import seed
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
today=datetime.date.today()
SLOPE={'EXSA.DE':-0.05,'EXV4.DE':0.0,'EXH9.DE':-0.01,'EXH4.DE':-0.02,'EXV5.DE':-0.03,'EXH1.DE':-0.09,'EXV3.DE':-0.10,'EXV1.DE':-0.15,'^GSPC':0.02}
def historique(route):
    b=json.loads(route.request.post_data or '{}'); out={}
    for t in b.get('tickers',[]):
        s=SLOPE.get(t,0.03); pts=[]
        for k in range(120,-1,-1):
            d=today-datetime.timedelta(days=k)
            if d.weekday()>=5: continue
            c=100*math.exp(s*(120-k)/30)
            pts.append({'date':d.isoformat(),'close':round(c,3),'high':c,'low':c,'volume':None})
        out[t]={'currency':'EUR','points':pts}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
d1=(today-datetime.timedelta(days=2)).isoformat()+'T08:30:00Z'; d2=(today-datetime.timedelta(days=9)).isoformat()+'T08:30:00Z'
SUB=[{'title':'Point Hebdo #41','link':'https://exemple.substack.com/p/point-hebdo-41','date':d1,'text':'Cette semaine les banques ont souffert et Saint-Gobain a publié. Un long texte d’exemple pour voir comment le début de l’article se présente dans la carte.','image':None},
     {'title':'Point Hebdo #40','link':'https://exemple.substack.com/p/point-hebdo-40','date':d2,'text':'Texte','image':None}]
DESC='Présentation\n00:00 INTRO\n08:22 SAISONNALITÉ\n13:46 PUBLICATIONS\n27:32 RÉCAP ÉCO\n38:44 MACRO\n51:52 CAC/SMALL/MID\n54:04 ASML/SAF/TTE/AF\n1:01:44 SAN/SGO/ENGI/MC\n1:13:57 BESI/STM\n1:21:45 NVDA/AAPL\n1:32:21 PROJETS 2027'
YT=[{'title':'Un court extrait','link':'https://www.youtube.com/shorts/aaaaaaaaaaa','date':d1,'text':'extrait','image':None,'videoId':'aaaaaaaaaaa'},
    {'title':'BOURSE : la semaine en exemple','link':'https://www.youtube.com/watch?v=bbbbbbbbbbb','date':(today-datetime.timedelta(days=5)).isoformat()+'T10:00:00Z','text':DESC,'image':None,'videoId':'bbbbbbbbbbb'}]
flux_reqs=[]
def flux(route):
    u=json.loads(route.request.post_data or '{}').get('url',''); flux_reqs.append(u)
    body={'items':YT} if 'youtube' in u else {'items':SUB} if 'marcbond' in u else {'error':'Le site a répondu 404.'}
    route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/historique',historique); pg.route('**/api/flux',flux)
    pg.route('**/api/marche',lambda r: r.fulfill(status=200,content_type='application/json',body='{"indices":[]}'))
    pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}'))
    seed(pg); pg.wait_for_timeout(1500)
    # 1.6.0 : ces cartes sont dans l’onglet Actualité du marché
    pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(1500)
    pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(2500)  # 1.7.1 : vidéos dans l’onglet Semaine
    pg.get_by_role('region',name='Où va l’argent en ce moment').get_by_role('button',name='1 mois').click(); pg.wait_for_timeout(1500)
    ro=pg.get_by_role('region',name='Où va l’argent en ce moment'); rt=norm(ro.inner_text()) if ro.count() else ''
    res['rotation : carte affichée']=ro.count()==1
    res['rotation : phrase']='font mieux que le marché' in rt and 'font moins bien' in rt
    res['rotation : santé en tête']=rt.find('Santé')<rt.find('Finance') and rt.find('Santé')>0  # 1.6.3 : Banques est dans le détail replié de Finance
    res['rotation : ta part (Saint-Gobain = industrie)']='Industrie' in rt
    if ro.count(): ro.screenshot(path=f'{OUT}/rotation.png')
    res['rotation : États-Unis à côté (1.6.0)']='S&P 500' in rt and 'Conso de base' in rt
    ro.get_by_role('button',name='3 mois').click(); pg.wait_for_timeout(300)
    res['rotation : 3 mois']='Sur 3 mois' in norm(ro.inner_text())
    pg.reload(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(2500)
    ro=pg.get_by_role('region',name='Où va l’argent en ce moment')
    res['onglet Semaine gardé']=pg.get_by_role('tab',name='Cette semaine').get_attribute('aria-selected')=='true'  # 1.7.1 : la période suit l’onglet
    fv=pg.get_by_role('region',name='La vidéo du vendredi'); ft=norm(fv.inner_text()) if fv.count() else ''
    res['vidéo : la longue, pas l’extrait']='BOURSE : la semaine en exemple' in ft and 'Un court extrait' not in ft
    res['vidéo : tes lignes']='Saint-Gobain · 1:01:44' in ft and 'BESI · 1:13:57' in ft
    res['vidéo : lien au bon moment']=fv.locator('a[href="https://www.youtube.com/watch?v=bbbbbbbbbbb&t=3704s"]').count()>=1
    res['vidéo : thèmes lisibles']='Saisonnalité' in ft and 'Récap éco' in ft
    if fv.count(): fv.screenshot(path=f'{OUT}/video_vendredi.png')
    le=pg.get_by_role('region',name='Mes lectures'); lt=norm(le.inner_text()) if le.count() else ''
    res['lectures : Marc Bond par défaut']='Point Hebdo #41' in lt and 'Marc Bond' in lt
    res['lectures : nouveau']='nouveau' in lt
    res['lectures : lignes citées']='Tes lignes citées' in lt and 'Saint-Gobain' in lt
    if le.count(): le.screenshot(path=f'{OUT}/lectures.png')
    le.get_by_role('button',name='+ Ajouter un auteur').click()
    le.get_by_label('Adresse de son Substack').fill('medium.com/x')
    res['lectures : adresse refusée expliquée']='seuls les Substack' in norm(le.inner_text())
    le.get_by_label('Adresse de son Substack').fill('https://autre.substack.com/p/article'); le.get_by_label('Nom affiché').fill('Autre')
    le.get_by_role('button',name='Ajouter',exact=True).click(); pg.wait_for_timeout(800)
    res['lectures : flux demandé à la bonne adresse']='https://autre.substack.com/feed' in flux_reqs
    res['lectures : erreur polie']='Articles de Autre pas lus' in norm(le.inner_text())
    pg.reload(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(2000)
    res['lectures : auteur gardé']='Autre' in norm(pg.get_by_role('region',name='Mes lectures').inner_text())
    pg.screenshot(path=f'{OUT}/accueil_v9.png',full_page=True)
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    br.close()
