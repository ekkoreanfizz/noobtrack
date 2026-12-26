import re
# 1.5.0 : « Où va l'argent », « La vidéo du vendredi », « Mes lectures » sur la vue d'ensemble. Données fictives.
import json, os, datetime, math
from playwright.sync_api import sync_playwright
from seed import seed, page_marche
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
    pg.route('**/api/chaine',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'name':'Autre','feed':'https://autre.substack.com/feed'})))
    seed(pg); pg.wait_for_timeout(1500)
    # 1.6.0 : ces cartes sont dans l’onglet Actualité du marché
    page_marche(pg,'Jour'); pg.wait_for_timeout(1500)
    page_marche(pg,'Semaine'); pg.wait_for_timeout(2500)  # 1.7.1 : vidéos dans l’onglet Semaine
    # (Onglet Semaine gardé : remplacé par l’entrée « Marché de la semaine » du menu.)
    pg.get_by_role('button',name='Ressources').first.click(); pg.get_by_role('button',name='Suivre Le Podcast').click(); pg.get_by_role('button',name='Ajouter').click(); pg.get_by_role('button',name='Suivre Marc Bond').click(); pg.keyboard.press('Escape'); pg.wait_for_timeout(1500)  # 1.9.2 : page Ressources (les titres de la vidéo : ressources_ui.py)
    ft=norm(pg.locator('body').inner_text())
    res['vidéo : la longue, pas l’extrait']='BOURSE : la semaine en exemple' in ft and 'Un court extrait' not in ft
    le=pg.get_by_role('region',name='Les dernières sorties'); lt=norm(le.inner_text())
    res['lectures : dans le hub']='Point Hebdo #41' in lt and 'Marc Bond' in lt
    res['lectures : nouveau']='nouveau' in norm(le.get_by_role('button',name='Point Hebdo #41').inner_text())
    le.screenshot(path=f'{OUT}/lectures.png')
    le.get_by_role('button',name='Point Hebdo #41').click(); pg.wait_for_timeout(500)
    res['lectures : lignes citées']='Tes titres dans cet article' in (at:=norm(pg.get_by_role('region',name='Article',exact=True).inner_text())) and 'Saint-Gobain' in at
    pg.get_by_role('button',name='Toutes les sorties').click(); pg.get_by_role('button',name='Ajouter').click(); d=pg.get_by_role('dialog')
    d.get_by_label('Colle l’adresse').fill('https://autre.substack.com/p/article'); d.get_by_role('button',name='Ajouter',exact=True).click(); d.get_by_text('Autre est dans ta liste').wait_for(); pg.keyboard.press('Escape'); pg.wait_for_timeout(800)
    res['lectures : flux demandé à la bonne adresse']='https://autre.substack.com/feed' in flux_reqs
    res['lectures : erreur polie']='Articles de Autre pas lus' in norm(pg.locator('body').inner_text())
    pg.reload(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Ressources').first.click(); pg.wait_for_timeout(1500); res['lectures : auteur gardé']='Autre' in norm(pg.get_by_role('group',name='Ceux que tu suis').inner_text())
    pg.screenshot(path=f'{OUT}/accueil_v9.png',full_page=True)
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    br.close()
