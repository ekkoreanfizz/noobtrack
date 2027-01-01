import json,sys,os,datetime,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H, show_all_dash, show_all_invest
from playwright.sync_api import sync_playwright
# Version 1.4.0 : cours et risque, concurrents, alerte, renfort, ETF qui se recoupent et leurs frais,
# plus-values réalisées, carte Évolution du patrimoine, performance dans le bilan. Données fictives.
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]; hist_reqs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
today=datetime.date.today()
days=[d for d in (today-datetime.timedelta(days=i) for i in range(5*365,-1,-1)) if d.weekday()<5]
def walk(s,end,drop=0):
    rnd=random.Random(s); v=[1.0]
    for i in range(1,len(days)): v.append(v[-1]*(1+0.0002+rnd.gauss(0,0.012)))
    if drop: v[-1]=v[-2]*(1+drop)
    k=end/v[-1]; return [x*k for x in v]
PX={t:px for (n,t,i,q,pr,px,ty,s) in H}; PX.update({'PSP5.PA':52.1,'DG.PA':118.0,'HOLN.SW':52.0})
def candles(t):
    v=walk(abs(hash(t))%1000,PX.get(t,100),-0.082 if t.startswith('SGO') else 0)
    return {'currency':'EUR','points':[{'date':d.isoformat(),'close':round(c,4),'high':round(c*1.01,4),'low':round(c*0.99,4),'volume':int(1e5*(3 if (i==len(days)-1 and t.startswith('SGO')) else 1+0.3*math.sin(i)))} for i,(d,c) in enumerate(zip(days,v))]}
def historique(route):
    b=json.loads(route.request.post_data or '{}'); hist_reqs.append(b)
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:candles(t) for t in b.get('tickers',[])}}))
W=walk(7,40.93)
def bench(route):
    b=json.loads(route.request.post_data or '{}')
    rows=[{'date':d.isoformat(),**({'WORLD':round(W[i],4)} if 'WORLD' in (b.get('presets') or []) else {})} for i,d in enumerate(days)]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'benchmarks':rows,'errors':{}}))
def quotes(route):
    b=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':PX.get(t,100),'changePercent':(-8.2 if t.startswith('SGO') else 0.4),'marketTime':now,'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
TER={'FR0010756098':0.38,'FR0011871128':0.15,'FR0013380607':0.25}
def justetf(route):
    isin=json.loads(route.request.post_data or '{}').get('isin','')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'notFound':True,'ter':TER.get(isin)}))
def dividends(route):
    b=json.loads(route.request.post_data or '{}')
    y=(today-datetime.timedelta(days=120)).isoformat()
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':([{'date':y,'amount':2.3}] if t.startswith('SGO') else [])} for t in b.get('tickers',[])}}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/historique',historique); pg.route('**/api/benchmark-history',bench); pg.route('**/api/stock-quotes',quotes)
    pg.route('**/api/justetf**',justetf); pg.route('**/api/dividends',dividends)
    pg.route('**/api/marche',lambda r: r.fulfill(status=200,content_type='application/json',body='{"indices":[]}'))
    pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}'))
    y=seed(pg)
    pg.wait_for_timeout(1200)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    pea=s['brokerEnvelopes'][0]['id']  # l'appli redonne de nouveaux identifiants aux comptes
    # Une 2e ligne surtout américaine, une vente partielle de Veolia (ordres du plus récent au plus ancien), un objet de valeur.
    s['holdings'].append(dict(id='hsp',name='Amundi S&P 500',ticker='PSP5.PA',isin='FR0011871128',type='ETF',sectors=[],regions=[],qty=0,pru=0,price=52.1,dividend=0,envelopeId=pea,exposure={'sectors':{'Technologie':33,'Finance':13,'Santé':10,'Autres secteurs':44},'countries':{'États-Unis':100}}))
    s['brokerOrders'].append(dict(id='osp',envelopeId=pea,ticker='PSP5.PA',name='Amundi S&P 500',isin='FR0011871128',side='buy',qty=40,price=48.0,fees=0,ttf=0,date=f'{y}-06-10'))
    s['brokerOrders'].insert(0,dict(id='sv',envelopeId=pea,ticker='VIE.PA',name='Veolia',isin='FR0000124141',side='sell',qty=5,price=36.0,fees=1.0,ttf=0,date=f'{y}-11-20'))
    s['brokerOrders'].sort(key=lambda o:o['date'],reverse=True)
    s['valuables']=[{'id':'v1','name':'Montre','category':'Montres','purchasePrice':0,'estimates':[{'date':f'{y}-12-01','value':9000}]}]
    for _ in range(4):  # une écriture en attente de la page peut passer après la nôtre : on rejoue
        pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(1500)
        _o=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]['brokerOrders']
        if any(o['side']=='sell' and o['ticker']=='VIE.PA' for o in _o): break
    nw=[];pf=[]
    for k in range(45,0,-1):
        d=(today-datetime.timedelta(days=k)).isoformat()
        inv=12000+k*-10; nw.append({'date':d,'total':inv+11610+9000+264000-168713,'savings':11610,'investments':inv,'employeeSavings':0,'realEstate':264000-168713,'valuables':9000}); pf.append({'date':d,'value':inv,'cost':11500})
    pg.evaluate("([a,b])=>{localStorage.setItem('networth-snapshots-v1',a);localStorage.setItem('portfolio-snapshots-v1',b)}",[json.dumps(nw),json.dumps(pf)])
    pg.reload(); pg.wait_for_timeout(3000)

    # Alerte à l'ouverture
    al=pg.get_by_role('status').filter(has_text='depuis hier').first
    at=norm(al.inner_text()) if al.count() else ''
    res['alerte : Saint-Gobain −8,2 %']='Saint-Gobain a perdu 8,2 % depuis hier' in at
    res['alerte : seulement les gros mouvements']='Veolia' not in at
    if al.count(): al.screenshot(path=f'{OUT}/alerte.png')
    al.locator('select').select_option('8'); pg.reload(); pg.wait_for_timeout(2500)
    al=pg.get_by_role('status').filter(has_text='depuis hier').first; at=norm(al.inner_text()) if al.count() else ''
    res['alerte : seuil gardé au redémarrage']=al.locator('select').input_value()=='8' and 'Veolia' not in at and 'Saint-Gobain' in at
    al.get_by_role('button',name='Masquer l’alerte pour aujourd’hui').click(); pg.reload(); pg.wait_for_timeout(2500)
    res['alerte : masquée jusqu’à demain']=pg.get_by_role('status').filter(has_text='depuis hier').count()==0
    # Carte Évolution du patrimoine (dans « Personnaliser » depuis 1.9.0)
    show_all_dash(pg); show_all_invest(pg)
    ev=pg.get_by_role('region',name='Évolution du patrimoine'); ev.scroll_into_view_if_needed(); pg.wait_for_timeout(800); et=norm(ev.inner_text())
    res['patrimoine : objets de valeur']='Objets de valeur' in et
    res['patrimoine : boutons de période']=all(ev.get_by_role('button',name=k,exact=True).count()==1 for k in ('1 sem.','1 mois','6 mois','1 an','Tout'))
    res['patrimoine : gain réel séparé']='Dont gagné par tes placements' in et and 'Dont argent ajouté ou saisi' in et
    res['patrimoine : courbe']=ev.locator('.recharts-area').count()==1
    res['patrimoine : postes à 0 cachés']='Épargne salariale' not in et
    ev.screenshot(path=f'{OUT}/patrimoine.png')
    ev.get_by_role('button',name='Dates',exact=True).click(); pg.wait_for_timeout(200)
    res['patrimoine : dates précises']=ev.locator('input[type=date]').count()==2
    # Investissements : réalisé, renfort, recoupement, frais
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2500)
    head=norm(pg.inner_text('main'))  # refonte : les tuiles « En bref » sont remplacées par le bandeau ; le réalisé a sa carte (vérifiée juste après)
    res['bandeau : plus-value sur l’investi']='de plus-value sur' in head
    
    rc=pg.get_by_role('region',name='Plus-values réalisées').first; rt=norm(rc.inner_text()) if rc.count() else ''
    res['réalisé : Veolia vendue en partie']='Veolia' in rt and 'en partie' in rt
    if rc.count(): rc.scroll_into_view_if_needed(); rc.screenshot(path=f'{OUT}/realise.png')
    pg.get_by_role('tab',name='Mon risque').click(); pg.wait_for_timeout(1500)  # onglet Mon risque
    ov=pg.get_by_role('region',name='Ce qui pèse le plus').locator('p',has_text='ETF se recoupent').first
    res['recoupement affiché']=ov.count()==1 and 'États-Unis' in norm(ov.inner_text())
    if ov.count(): ov.scroll_into_view_if_needed(); ov.screenshot(path=f'{OUT}/recoupement.png')
    pg.get_by_role('tab',name='Mes comptes').click(); pg.wait_for_timeout(800)
    pg.get_by_role('button',name='Frais',exact=True).click(); pg.wait_for_timeout(300)  # 1.9.23 : carte repliée
    fc=pg.locator('section:has(h2:text("Ce que te coûtent tes ETF"))').first; ft=norm(fc.inner_text()) if fc.count() else ''
    res['frais des ETF : 0,38 %']='0,38 %' in ft and '/ an' in ft
    if fc.count(): fc.screenshot(path=f'{OUT}/frais_etf.png')
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(1500)  # refonte : vue d’un compte
    pg.get_by_role('button',name='Plus d’actions pour Saint-Gobain').first.click(); pg.wait_for_timeout(200)
    pg.get_by_role('menuitem',name='Et si je renforce ?').click(); pg.wait_for_timeout(1200)
    dlg=pg.get_by_role('dialog'); dt=norm(dlg.inner_text())
    res['renfort : 6 parts pour 500 €']='6 parts' in dt
    res['renfort : PRU et poids']='PRU' in dt and 'Poids dans PEA' in dt
    res['renfort : dividende en plus']='Dividende par an' in dt and '+13,80 €' in dt
    dlg.screenshot(path=f'{OUT}/renfort.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # Analyse des titres : cours et risque
    pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(2500)
    pg.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]').first.click(); pg.wait_for_timeout(1500)
    pg.get_by_role('dialog').get_by_role('tab',name='Cours').click(); pg.wait_for_timeout(2500)
    dlg=pg.get_by_role('dialog'); dt=norm(dlg.inner_text())
    res['cours : 52 semaines']='Sur 52 semaines' in dt
    res['cours : gain sur le PRU']='sur ton PRU' in dt
    pg.locator('.title-chart canvas').first.wait_for(timeout=15000); res['cours : graphique en bougies']=dlg.get_by_role('img',name='une bougie = 1').count()==1 and dlg.get_by_label('Nombre de bougies du RSI').count()==1  # 1.9.6 : Lightweight Charts
    res['cours : pas de carte à part, sauf lecture d’un gros mouvement récent']=('Lecture technique du' in dt and 'À confirmer à la clôture' in dt) or 'Où en est le cours' not in dt  # 1.9.22
    res['cours : historique demandé avec le symbole']=any('SGO.PA' in r.get('tickers',[]) for r in hist_reqs)
    dlg.get_by_role('tab',name='Concurrents').click(); dlg.get_by_role('button',name='+ Ajouter un concurrent').click(); pg.wait_for_timeout(200)
    res['concurrents : recherche']=dlg.get_by_role('combobox').count()+dlg.locator('input').count()>0
    dlg.get_by_role('button',name='Fermer',exact=True).last.click()
    # Concurrent ajouté directement dans les données (la recherche Yahoo n'est pas joignable ici)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    for h in s['holdings']:
        if h['ticker']=='SGO.PA': h['peers']=[{'ticker':'DG.PA','name':'Vinci'},{'ticker':'HOLN.SW','name':'Holcim'}]
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(2500)
    pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(2500)
    pg.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]').first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('dialog').get_by_role('tab',name='Concurrents').click(); pg.get_by_role('dialog').get_by_text('Pire baisse').wait_for(); pg.wait_for_timeout(1500)
    dlg=pg.get_by_role('dialog'); dt=norm(dlg.inner_text())
    res['concurrents : tableau']='Vinci' in dt and 'Holcim' in dt and 'ta ligne' in dt and 'Pire baisse' in dt and any(k in dt for k in ('Calme','Agitée','Très agitée'))
    dlg.locator('div.max-h-\\[90vh\\], [role=dialog] > div').first.screenshot(path=f'{OUT}/cours_risque.png') if False else dlg.screenshot(path=f'{OUT}/cours_risque.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # Bilan : performance des investissements
    pg.get_by_role('button',name='Bilan').first.click(); pg.wait_for_timeout(3000)
    bi=pg.get_by_role('region',name='Performance des investissements'); bt=norm(bi.inner_text()) if bi.count() else ''
    res['bilan : performance des investissements']='Performance' in bt and ('En hausse' in bt or 'En baisse' in bt)
    if bi.count(): bi.screenshot(path=f'{OUT}/bilan_invest.png')
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    br.close()
