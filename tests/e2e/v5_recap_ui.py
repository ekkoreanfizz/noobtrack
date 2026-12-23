import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
def norm(x): return x.replace(' ',' ').replace('\xa0',' ')
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]; names=[]
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
PCT={'SGO':-3.1}
def quotes(route):
    body=json.loads(route.request.post_data or '{}')
    out=[{'ticker':t,'price':None,'changePercent':PCT.get(t.split('.')[0].split(':')[-1],-0.5),'marketTime':now,'resolvedSymbol':t+'.PA','currency':'EUR'} for t in (body.get('tickers') or [])]
    for q in out: q['price']=100.0
    out+=[{'ticker':t,'price':100,'nativePrice':100,'nativeCurrency':'USD','changePercent':0.8,'marketTime':now,'resolvedSymbol':t} for t in (body.get('nativeTickers') or [])]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':out}))
def marche(route):
    ix=[('cac','CAC 40',-0.4,7300),('stoxx','Stoxx 600',-0.3,560),('world','Monde (MSCI World)',-0.6,170),('sp','S&P 500',-0.9,6500),('nasdaq','Nasdaq',-1.4,21000),('gold','Or',0.8,2700),('eurusd','Euro / dollar',0.2,1.052),('vix','Indice de peur (VIX)',5,22)]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'indices':[{'id':a,'label':b,'changePercent':c,'price':d,'marketTime':now} for a,b,c,d in ix]}))
def actus(route):
    items=json.loads(route.request.post_data or '{}').get('items',[])
    names.extend(i.get('name','') for i in items)
    def fake(i):
        if i.get('name')=='CAC 40': return [{'title':'Le CAC 40 recule avant la décision de la BCE sur les taux (titre fictif)','publisher':'BFM Bourse','link':'https://example.com/c','time':now}]
        if 'Saint-Gobain' in i.get('name',''): return [{'title':'Saint-Gobain négocie le rachat d’un concurrent (titre fictif)','publisher':'Zonebourse','link':'https://example.com/a','time':now},{'title':'Saint-Gobain : accord en vue pour une acquisition (titre fictif)','publisher':'Boursorama','link':'https://example.com/b','time':now}]
        return []
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'news':{i['key']:fake(i) for i in items}}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',quotes); pg.route('**/api/marche',marche); pg.route('**/api/actus',actus); pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    seed(pg); pg.wait_for_timeout(1500)
    # 1.6.0 : ces cartes sont dans l’onglet Actualité du marché
    pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(2500)
    band=pg.get_by_role('region',name='La séance'); sec=pg.get_by_role('region',name='Tes lignes aujourd’hui')  # refonte : bandeau + carte des lignes
    t=(band.inner_text()+'\n'+sec.inner_text()).replace('\u202f',' ').replace('\xa0',' ')
    if os.environ.get('DUMP'): print(t); print('=== buttons', [x.inner_text()[:30] for x in pg.locator('main button[aria-pressed]').all()])
    res['carte affichée']='La séance' in t
    res['séance du jour']='La séance d’aujourd’hui · cours de' in t
    res['ambiance nerveuse (VIX 22)']='nerveuse' in t
    res['indices affichés (sans euro/dollar, retiré à la demande)']='CAC 40' in t and 'Nasdaq' in t and 'Euro / dollar' not in t
    res['autres lignes : suit le marché']='suit la baisse de son marché' in t
    res['articles repliés']='Saint-Gobain négocie le rachat' not in t and 'Voir les 2 articles' in t
    res['1re ligne : la raison']='Saint-Gobain : la presse parle d’un rachat ou d’une cession.' in t
    res['2e ligne : société ou marché']='Baisse bien plus forte que le CAC 40 (−0,4 %) : c’est lié à la société, pas au marché.' in t
    sec.get_by_role('button',name='Voir les 2 articles').click(); pg.wait_for_timeout(200)
    res['articles dépliés']=norm(sec.inner_text()).count('Saint-Gobain négocie le rachat')==1
    sec.get_by_role('button',name='Masquer les 2 articles').click()
    band.locator('button[aria-pressed]',has_text='CAC 40').first.click(); pg.wait_for_timeout(800)
    ti=norm(band.inner_text()+'\n'+sec.inner_text())
    res['clic sur le CAC 40 : raison']='CAC 40 −0,4 % : la presse parle surtout des taux d’intérêt et les banques centrales.' in ti
    res['clic sur le CAC 40 : mouvement mondial']='Toutes les grandes bourses baissent aujourd’hui : le mouvement est mondial, pas propre à la France.' in ti
    sec.screenshot(path=os.path.join(OUT,'recap_indice.png'))
    band.locator('button[aria-pressed]',has_text='CAC 40').first.click(); pg.wait_for_timeout(200)
    res['nom envoyé pour chercher les articles']='Saint-Gobain' in ' '.join(names)
    res['variation des placements']='tes placements sur la séance' in t
    sec.screenshot(path=os.path.join(OUT,'recap.png'))
    res['ligne sans article : phrase courte']='pas d’article aujourd’hui' in t or 'suit la baisse de son marché' in t
    res['onglet : la séance reste ouverte (pas repliable)']=band.get_by_role('button',name='La séance').count()==0 and 'ambiance du marché' in band.inner_text()
    # Site indisponible
    pg.unroute('**/api/stock-quotes'); pg.unroute('**/api/marche')
    pg.route('**/api/stock-quotes',lambda r: r.fulfill(status=502,body='{}')); pg.route('**/api/marche',lambda r: r.fulfill(status=502,body='{}'))
    pg.reload(); pg.wait_for_timeout(1200); pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(2500)  # refonte : relu à l’ouverture
    res['erreur claire si cotations indisponibles']='n’ont pas pu être lus' in pg.inner_text('main')
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    if errs: print(errs)
    b.close()
