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
    pg.route('**/api/matieres',lambda r: send(r,{'items':[{'id':'brent','group':'energie','label':'Pétrole Brent','symbol':'BZ=F','unit':'dollars par baril','price':80,'changePercent':-1.2,'contract':'BZG27.NYM'},{'id':'ble','group':'agricole','label':'Blé','symbol':'KE=F','unit':'cents de dollar par boisseau','price':586,'changePercent':0.4,'contract':'KEH27.CBT'}]}))
    seed(pg); page_marche(pg,'Jour'); band=pg.get_by_role('region',name='La séance'); tile=lambda n: band.locator('button[title^="Ouvrir le graphique"]').filter(has_text=n)
    tile('KOSPI').wait_for(); res['les huit indices de départ']=band.locator('button[title^="Ouvrir le graphique"]').count()==8
    band.get_by_role('button',name='Choisir').click(); band.get_by_role('checkbox',name='DAX').click(); tile('DAX').wait_for(); res['indice ajouté, demandé au serveur']=any('dax' in a for a in asked)
    band.get_by_role('checkbox',name='KOSPI').click(); band.get_by_role('button',name='Terminé').click(); res['indice retiré']=tile('KOSPI').count()==0
    tile('DAX').click(); dlg=pg.get_by_role('dialog',name='DAX'); dlg.locator('[data-chart-box] canvas').first.wait_for(); res['un clic ouvre le graphique, même pour un indice ajouté']=True
    dlg.get_by_text('pas d’article sur ce marché').wait_for(); res['la fiche dit pourquoi il bouge']=True; res['niveau en points']='pts' in dlg.inner_text()
    dlg.get_by_role('button',name='Titre suivant').click(); pg.get_by_role('dialog',name='S&P 500').locator('[data-chart-box] canvas').first.wait_for(); res['flèche : indice suivant']=True
    pg.keyboard.press('Escape'); pg.get_by_role('dialog').wait_for(state='detached'); res['Échap revient au marché']=tile('DAX').is_visible()
    pg.get_by_role('button',name='Pétrole Brent').click(); dlg=pg.get_by_role('dialog',name='Pétrole Brent'); dlg.locator('[data-chart-box] canvas').first.wait_for(); t=dlg.inner_text(); res['matière première : un clic ouvre son graphique']='dollars par baril' in t and 'sur la séance' in t
    dlg.get_by_role('button',name='Titre suivant').click(); dlg=pg.get_by_role('dialog',name='Blé'); dlg.locator('[data-chart-box] canvas').first.wait_for(); res['matière suivante, en cents']='cents' in dlg.inner_text(); pg.keyboard.press('Escape'); dlg.wait_for(state='detached')
    pg.reload(); page_marche(pg,'Jour'); tile('DAX').wait_for(); res['choix gardé après avoir rouvert']=tile('KOSPI').count()==0
    page_marche(pg,'Semaine'); week=pg.get_by_role('region',name='La semaine'); week.get_by_role('button',name='Choisir').click()
    week.locator('button[title^="Ouvrir le graphique"]').filter(has_text='CAC 40').click(); pg.get_by_role('dialog',name='CAC 40').locator('[data-chart-box] canvas').first.wait_for(); res['le clic ouvre aussi le graphique dans Semaine']=True; pg.keyboard.press('Escape'); pg.get_by_role('dialog').wait_for(state='detached')
    res['même choix pour la semaine']=week.get_by_role('checkbox',name='DAX').get_attribute('aria-checked')=='true' and week.get_by_role('checkbox',name='KOSPI').get_attribute('aria-checked')=='false'
    for n in week.get_by_role('checkbox',checked=True).all_inner_texts(): week.get_by_role('checkbox',name=n,exact=True).click()
    res['le dernier indice reste']=week.get_by_role('checkbox',checked=True).count()==1
    res['aucune erreur de page']=not errs; b.close()
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs',errs)
