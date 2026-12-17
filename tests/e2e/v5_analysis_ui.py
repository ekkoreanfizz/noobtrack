import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]
today=datetime.date.today(); Y=today.year
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def divs(sym):
    if sym.startswith('SGO'): return [{'date':f'{y}-06-10','amount':round(1.3+0.1*(y-Y+10),2)} for y in range(Y-10,Y+1)]
    if sym.startswith('VIE'): return [{'date':f'{y}-05-12','amount':a} for y,a in zip(range(Y-6,Y+1),[1.0,1.0,0.5,1.0,1.12,1.25,1.4])]
    if sym.startswith('BESI'): return [{'date':f'{y}-{m}-01','amount':1.1} for y in range(Y-3,Y+1) for m in ('04','10')]
    return []
def dividends(route):
    b=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[d for d in divs(t) if d['date']<=today.isoformat()]} for t in b.get('tickers',[])}}))
def quotes(route):
    b=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':100,'changePercent':(-2.5 if t.startswith('SGO') else 0.4),'marketTime':datetime.datetime.now(datetime.timezone.utc).isoformat(),'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/dividends',dividends); pg.route('**/api/stock-quotes',quotes); pg.route('**/api/marche',lambda r: r.fulfill(status=200,content_type='application/json',body='{"indices":[]}')); pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}')); pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    seed(pg)
    # Variation du jour dans les lignes
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(1500)
    t=norm(pg.inner_text('main'))
    res['lignes : variation du jour sous le cours']='−2,50 %' in t and '+0,40 %' in t
    res['lignes : total du jour']='auj.' in t
    # Analyse
    pg.get_by_role('button',name='Analyse des titres').first.click(); pg.wait_for_timeout(1500)
    t=norm(pg.inner_text('main'))
    res['page analyse']='Tes titres' in t and 'Calendrier des dividendes' in t and 'Projection des dividendes' in t
    res['tableau : Saint-Gobain régulier']='Saint-Gobain' in t and 'Régulier' in t
    res['tableau : Veolia a baissé']='A baissé en' in t
    res['tableau : ETF sans dividende']='pas de dividende' in t
    pg.get_by_role('region',name='Tes titres').screenshot(path=os.path.join(OUT,'analyse_titres.png'))
    cal=pg.get_by_role('region',name='Calendrier des dividendes'); ct=norm(cal.inner_text())
    res['calendrier : par mois']='Juin '+str(Y+1) in ct or 'Mai '+str(Y+1) in ct
    res['calendrier : 3 tuiles']='Prochain détachement' in ct and 'Estimé sur 12 mois' in ct and 'Reçus sur 12 mois' in ct
    cal.screenshot(path=os.path.join(OUT,'analyse_calendrier.png'))
    pr=pg.get_by_role('region',name='Projection des dividendes'); pt=norm(pr.inner_text())
    res['projection : chiffres']='Aujourd’hui' in pt and 'Cumulé sur 20 ans' in pt and 'Détail par ligne' in pt
    pr.get_by_role('slider',name='Horizon').fill('10'); pg.wait_for_timeout(200)
    res['projection : curseur horizon']='Cumulé sur 10 ans' in norm(pr.inner_text())
    pr.get_by_role('switch').click(); pg.wait_for_timeout(200)
    res['projection : réinvestir non']='Réinvestir les dividendes : non' in pr.inner_text()
    pr.screenshot(path=os.path.join(OUT,'analyse_projection.png'))
    # Fiche
    pg.get_by_role('region',name='Tes titres').get_by_text('Saint-Gobain').first.click(); pg.wait_for_timeout(400)
    res['fiche : s’ouvre sur Cours et risque (1.6.0)']=pg.get_by_role('tab',name='Cours et risque').get_attribute('aria-selected')=='true'
    w0=pg.get_by_role('dialog').bounding_box()['width']
    pg.get_by_role('tab',name='Dividende').click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog'); dt=norm(d.inner_text())
    res['fiche : Dividende dans la même fenêtre (1.6.1)']=d.count()==1 and abs(d.bounding_box()['width']-w0)<1 and pg.get_by_role('tab',name='Cours et risque').is_visible()
    res['fiche : rendements']='Rendement au cours' in dt and 'Sur ton prix d’achat' in dt and 'Rendement total' in dt
    res['fiche : PEA sans impôt']='PEA' in dt
    d.get_by_label('Taux de distribution en %').fill('120'); pg.wait_for_timeout(200)
    res['fiche : taux saisi → alerte']='Verse plus que son bénéfice' in d.inner_text()
    d.screenshot(path=os.path.join(OUT,'analyse_fiche.png'))
    d.get_by_role('button',name='Terminé').click(); pg.wait_for_timeout(300)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][str(st['currentYear'])]
    res['fiche : taux enregistré']=any(h.get('payoutRatio')==120 for h in s['holdings'])
    # Projection 3 scénarios
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(800)
    pg.get_by_role('radio',name='3 scénarios').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['scénarios : 3 cartes']='Prudent' in t and 'Moyen' in t and 'Optimiste' in t
    pg.get_by_role('button',name='modifier').click(); pg.get_by_placeholder('—').first.fill('37'); pg.wait_for_timeout(100)
    pg.get_by_placeholder('60').fill('54'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['scénarios : jusqu’à 54 ans (17 ans)']='jusqu’à 54 ans (17 ans)' in t
    pg.get_by_role('heading',name='Projection',exact=True).scroll_into_view_if_needed(); pg.evaluate("document.getElementById('main-scroll').scrollBy(0,-30)"); pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(OUT,'projection_scenarios.png'))
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    if errs: print(errs)
    b.close()
