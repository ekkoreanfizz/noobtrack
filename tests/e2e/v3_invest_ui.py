import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]; reqs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def hist(route):
    body=json.loads(route.request.post_data or '{}'); reqs.append(body)
    rows=[]
    months=['2025-12','2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12']
    for i,m in enumerate(months):
        r={'date':m+'-01'}
        for (n,t,isin,q,pr,px,typ,sc) in H: r[t]=round(pr*(1+0.01*(i-6)),2)
        r['^FCHI']=round(7500*(1+0.005*i),2)
        rows.append(r)
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'benchmarks':rows,'errors':{}}))
def quotes(route):
    body=json.loads(route.request.post_data or '{}'); tick=(body.get('tickers') or [])
    px={t:p for (n,t,i,q,pr,p,ty,s) in H}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':px.get(t,100),'currency':'EUR','name':None} for t in tick]}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/benchmark-history', hist); pg.route('**/api/stock-quotes', quotes)
    y=seed(pg)
    pg.get_by_role('button',name='Investissements').first.click(); pg.locator('svg[aria-label^="Carte du monde"]').wait_for(); pg.wait_for_timeout(1500)
    t=norm(pg.inner_text('main'))
    res['demande journalière']=any(r.get('interval')=='1d' for r in reqs)
    res['carte du monde']=pg.locator('svg[aria-label^="Carte du monde"]').count()==1
    fr_path=pg.locator('svg[aria-label^="Carte du monde"] path[data-country="France"]')
    fr_path.evaluate('e=>{const r=e.ownerSVGElement.getBoundingClientRect();e.dispatchEvent(new MouseEvent("mousemove",{bubbles:true,clientX:r.left+360,clientY:r.top+100}))}'); pg.wait_for_timeout(200)
    res['survol France : bulle']='France' in norm(pg.inner_text('main')) and 'double-clic pour le détail' in pg.inner_text('main')
    fr_path.evaluate('e=>{const r=e.ownerSVGElement.getBoundingClientRect();e.dispatchEvent(new MouseEvent("dblclick",{bubbles:true,clientX:r.left+360,clientY:r.top+100}))}'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['double-clic France : lignes dans la bulle']=pg.get_by_role('button',name='Fermer').count()>0 and 'CAC 40' in t
    pg.locator('section:has(h2:text-matches("^Pays"))').screenshot(path='out/map_pin.png')
    pg.get_by_role('button',name='Composition',exact=True).click(); pg.wait_for_timeout(500)  # 1.9.23 : carte repliée
    res['camembert secteurs']=pg.locator('.recharts-pie').count()>=2
    pg.get_by_role('tab',name='Performance').click(); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/t/perf.png',full_page=True); t=norm(pg.inner_text('main'))
    res['courbe d’évolution affichée']='Évolution' in t and 'Toi' in t
    pg.get_by_label('Comparer à').select_option(label='CAC 40'); pg.wait_for_timeout(1200)
    t=norm(pg.inner_text('main'))
    res['comparaison CAC 40']=pg.get_by_label('Comparer à').evaluate('e=>e.selectedOptions[0].textContent')=='CAC 40'
    print('DBG',[l for l in t.split('\n') if '2026' in l][:4])
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(700)
    pg.screenshot(path=f'{OUT}/invest_full.png')
    pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(300)
    pg.evaluate("document.documentElement.classList.add('dark')"); pg.wait_for_timeout(400)
    pg.screenshot(path=f'{OUT}/invest_full_dark.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
