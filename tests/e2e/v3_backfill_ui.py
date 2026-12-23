import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]
def search(route):
    q=json.loads(route.request.post_data or '{}').get('q','')
    out={'FR0000124141':[{'symbol':'VIE.PA','name':'Veolia','exchange':'Paris','type':'Action','sector':'Utilities'}]}.get(q,[])
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/search',search)
    y=seed(pg)
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2000)
    pg.get_by_role('button',name='actualiser',exact=True).first.click(); pg.wait_for_timeout(2500)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); h=[x for x in st['years'][y]['holdings'] if x['ticker']=='VIE.PA'][0]
    res['Veolia : secteur rempli tout seul']=h.get('sector')=='Services publics' and h.get('country')=='France'
    sg=[x for x in st['years'][y]['holdings'] if x['ticker']=='SGO.PA'][0]
    res['secteur déjà choisi non écrasé']=sg.get('sector')=='Industrie'
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
