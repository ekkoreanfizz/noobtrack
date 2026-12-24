# Dividendes dans Investissements : ligne entrée aujourd'hui et aller-retour sur la page (bug corrigé en 1.2.9).
import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; calls=[]
today=datetime.date.today(); Y=today.year
last=(today-datetime.timedelta(days=60)).isoformat()
def dividends(route):
    b=json.loads(route.request.post_data or '{}'); calls.append(b)
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':([{'date':last,'amount':2.2}] if t.startswith('SGO') and last>=b.get('from','') else [])} for t in b.get('tickers',[])}}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/dividends',dividends); pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body='')); pg.route('**/api/stock-quotes',lambda r: r.fulfill(status=200,content_type='application/json',body='{"quotes":[]}'))
    y=seed(pg)
    # Toutes les lignes entrées aujourd'hui (comme quand on commence l'appli).
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    for o in st['years'][y]['brokerOrders']: o['date']=today.isoformat()
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(1200)
    def card(): return pg.locator('main').inner_text()
    def wait_upcoming():
        for _ in range(20):
            if 'Attendu sur 12 mois' in card() and 'Saint-Gobain' in card(): return True
            pg.wait_for_timeout(250)
        return False
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(700); pg.get_by_role('tab',name='Dividendes',exact=True).click(); pg.wait_for_timeout(1500)
    res['ligne récente : « À venir » affiché']=wait_upcoming() and 'Saint-Gobain' in card()
    res['historique demandé sur plusieurs années']=bool(calls) and calls[0].get('from','9999')<=f'{Y-5}-01-01'
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(600)
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(700); pg.get_by_role('tab',name='Dividendes',exact=True).click(); pg.wait_for_timeout(1500)
    res['après un aller-retour : toujours affiché']=wait_upcoming()
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    b.close()
