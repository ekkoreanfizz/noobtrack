import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def search(route):
    q=json.loads(route.request.post_data or '{}').get('q','')
    out={'VIE.PA':[{'symbol':'VIE.PA','name':'Veolia Environnement SA','exchange':'Paris','type':'Action','sector':'Industrials'}]}.get(q,[])
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/search',search)
    y=seed(pg)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    for h in s['holdings']:
        if h['ticker']=='VIE.PA': h.pop('isin',None); h.pop('sector',None); h.pop('country',None)
        if h['ticker']=='CW8.PA': h['ticker']='DCAM.PA'; h['name']='Amundi PEA Monde (MSCI World) UCITS ETF'; h.pop('isin',None)
    for o in s['brokerOrders']:
        if o['ticker']=='VIE.PA': o.pop('isin',None)
        if o['ticker']=='CW8.PA': o['ticker']='DCAM.PA'; o['name']='Amundi PEA Monde (MSCI World) UCITS ETF'; o.pop('isin',None)
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(2500)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); h=[x for x in st['years'][y]['holdings'] if x['ticker']=='VIE.PA'][0]
    res['Veolia complété au démarrage']=h.get('sector')=='Industrie' and h.get('country')=='France'
    t=norm(pg.inner_text('main'))
    print('DBG',[l for l in t.split('\n') if 'Amundi PEA Monde' in l or 'compléter' in l])
    res['DCAM plus dans « à compléter »']='à compléter' not in t or 'Amundi PEA Monde' not in t.split('à compléter')[1][:200]
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(700)
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(600)  # refonte : les lignes sont dans la vue d’un compte
    pg.get_by_role('button',name='Plus d’actions pour Amundi PEA Monde (MSCI World) UCITS ETF').click(); pg.get_by_role('menuitem',name='Modifier (nom, secteur, composition…)').click(); pg.wait_for_timeout(400)
    d=pg.get_by_role('dialog')
    res['DCAM : MSCI World reconnu d’après le nom']='Automatique : MSCI World (reconnu d’après le nom)' in norm(d.inner_text())
    d.screenshot(path='/tmp/dcam_modal.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
