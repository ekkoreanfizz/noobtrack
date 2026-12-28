"""Marché : choisir les indices du cadre brun, choix gardé et partagé entre Jour et Semaine."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import datetime
from seed import seed,page_marche
from playwright.sync_api import sync_playwright
errs=[]; res={}; asked=[]
ALL={'cac':'CAC 40','stoxx':'Stoxx 600','sp':'S&P 500','nasdaq':'Nasdaq','china':'Shanghai','kospi':'KOSPI','gold':'Or','btc':'Bitcoin','vix':'VIX'}
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def send(r,j): r.fulfill(status=200,content_type='application/json',body=json.dumps(j))
def marche(r):
    ids=json.loads(r.request.post_data or '{}').get('ids') or []; asked.append(ids)
    send(r,{'indices':[{'id':i,'label':ALL.get(i,i),'changePercent':1.2,'price':1000,'marketTime':now} for i in list(ALL)+[x for x in ids if x not in ALL]]})
def historique(r):
    day=datetime.date.today(); pts=[{'date':(day-datetime.timedelta(days=k)).isoformat(),'close':100+k%4} for k in range(30,-1,-1)]
    send(r,{'results':{t:{'currency':'EUR','points':pts} for t in json.loads(r.request.post_data or '{}').get('tickers',[])}})
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(10000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); pg.route('**/api/marche',marche); pg.route('**/api/historique',historique); pg.route('**/api/actus',lambda r: send(r,{'news':{}}))
    seed(pg); page_marche(pg,'Jour'); band=pg.get_by_role('region',name='La séance'); tile=lambda n: band.locator('button[aria-pressed]').filter(has_text=n)
    tile('KOSPI').wait_for(); res['les huit indices de départ']=band.locator('button[aria-pressed]').count()==8
    band.get_by_role('button',name='Choisir').click(); band.get_by_role('checkbox',name='DAX').click(); tile('DAX').wait_for(); res['indice ajouté, demandé au serveur']=any('dax' in a for a in asked)
    band.get_by_role('checkbox',name='KOSPI').click(); band.get_by_role('button',name='Terminé').click(); res['indice retiré']=tile('KOSPI').count()==0
    tile('DAX').click(); card=pg.get_by_role('region',name='Tes lignes aujourd’hui'); card.get_by_text('pas d’article sur ce marché').wait_for(); res['un clic dit pourquoi, même pour un indice ajouté']=True
    pg.reload(); page_marche(pg,'Jour'); tile('DAX').wait_for(); res['choix gardé après avoir rouvert']=tile('KOSPI').count()==0
    page_marche(pg,'Semaine'); week=pg.get_by_role('region',name='La semaine'); week.get_by_role('button',name='Choisir').click()
    res['même choix pour la semaine']=week.get_by_role('checkbox',name='DAX').get_attribute('aria-checked')=='true' and week.get_by_role('checkbox',name='KOSPI').get_attribute('aria-checked')=='false'
    for n in week.get_by_role('checkbox',checked=True).all_inner_texts(): week.get_by_role('checkbox',name=n,exact=True).click()
    res['le dernier indice reste']=week.get_by_role('checkbox',checked=True).count()==1
    res['aucune erreur de page']=not errs; b.close()
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs',errs)
