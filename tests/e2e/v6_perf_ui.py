import json,sys,os,datetime,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H, show_all_invest
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]; reqs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
today=datetime.date.today()
days=[today-datetime.timedelta(days=i) for i in range(4*365,-1,-1)]
days=[d for d in days if d.weekday()<5]
def walk(seed_, end):
    rnd=random.Random(seed_); v=[1.0]
    for i in range(1,len(days)): v.append(v[-1]*(1+0.0003+rnd.gauss(0,0.009)+0.004*math.sin(i/40)/40))
    k=end/v[-1]; return [round(x*k,4) for x in v]
SERIES={t:walk(i,px) for i,(n,t,isin,q,pr,px,typ,sc) in enumerate(H)}
SERIES['CW8.PA']=walk(1,40.93); SERIES['^FCHI']=walk(99,7900)
def hist(route):
    b=json.loads(route.request.post_data or '{}'); reqs.append(b)
    keys=b.get('tickers',[])
    if b.get('interval')=='1mo':
        rows=[]; seen=set()
        for i,d in enumerate(days):
            m=d.isoformat()[:7]
            if i+1<len(days) and days[i+1].isoformat()[:7]==m: continue
            rows.append({'date':m+'-01',**{k:SERIES[k][i] for k in keys if k in SERIES}})
    else:
        rows=[{'date':d.isoformat(),**{k:SERIES[k][i] for k in keys if k in SERIES}} for i,d in enumerate(days)]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'benchmarks':rows,'errors':{}}))
def quotes(route):
    b=json.loads(route.request.post_data or '{}')
    px={t:p for (n,t,i,q,pr,p,ty,s) in H}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':px.get(t,100),'changePercent':(-3.58 if t.startswith('SGO') else 0.4),'marketTime':datetime.datetime.now(datetime.timezone.utc).isoformat(),'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/benchmark-history',hist); pg.route('**/api/stock-quotes',quotes)
    for u in ('dividends','marche','actus'): pg.route(f'**/api/{u}',lambda r: r.fulfill(status=200,content_type='application/json',body='{"results":{},"indices":[],"news":{}}'))
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    seed(pg); show_all_invest(pg)
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2000)
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(800)  # refonte : vue d’un compte
    pg.wait_for_timeout(1500)
    lines=pg.locator('section:has(h2:text-matches("^Lignes du"))').first; lt=norm(lines.inner_text())
    res['lignes : 4 colonnes']=all(x in lt for x in ('Cours · aujourd’hui','Montant · poids','Plus-value')) and 'Prix moyen' not in lt
    res['lignes : parts et PRU sous le nom']='16 parts · PRU 77,46 €' in lt
    res['lignes : variation du jour']='−3,58 %' in lt and '+0,40 %' in lt
    lines.get_by_role('button',name='Plus d’actions pour Saint-Gobain').click(); pg.wait_for_timeout(200)  # refonte : Acheter et Vendre dans le menu ⋯
    res['lignes : Acheter et Vendre dans le menu']=pg.get_by_role('menuitem',name='Acheter').count()==1 and pg.get_by_role('menuitem',name='Vendre').count()==1
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    lines.screenshot(path=f'{OUT}/lignes_lisibles.png')
    ev=pg.locator('section:has(h2:text-matches("^Évolution"))').first
    ev.scroll_into_view_if_needed(); pg.wait_for_timeout(1500); et=norm(ev.inner_text())
    res['courbe : demande journalière']=any(r.get('interval')=='1d' for r in reqs)
    res['courbe : 3 chiffres']='Ton compte' in et and 'Écart' in et and 'MSCI World' in et
    res['courbe : 1 an absent (historique court)']=ev.get_by_role('radio',name='1 an',exact=True).count()==0
    res['courbe : tracée']=ev.locator('.recharts-line').count()==2
    res['tableau par année absent (1 année)']='Année par année' not in et
    ev.screenshot(path=f'{OUT}/perf_courbe.png')
    ev.get_by_role('radio',name='Valeur en €').click(); pg.wait_for_timeout(600)
    res['valeur € : plus de 3A (1.6.1)']=ev.get_by_role('radio',name='3A',exact=True).count()==0
    for k in ('1M','YTD','6M','1A','Depuis le début'):
        if not ev.get_by_role('radio',name=k,exact=True).count(): continue  # période plus longue que l’historique
        ev.get_by_role('radio',name=k,exact=True).click(); pg.wait_for_timeout(300)
        et=norm(ev.inner_text()); res[f'valeur € : {k}']='sur la période' in et and ev.locator('.recharts-area').count()==1
    res['valeur € : lignes vraiment détenues (1.6.1)']='les lignes que tu avais vraiment ce jour-là' in et and 'quantités d’aujourd’hui' not in et
    res['valeur € : argent investi tracé (1.6.1)']='Argent investi (achats moins ventes)' in et and ev.locator('.recharts-line').count()==1
    res['valeur € : plus de pointillé du zéro (1.6.1)']=ev.locator('.recharts-reference-line').count()==0
    ev.screenshot(path=f'{OUT}/valeur_euros.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    br.close()
