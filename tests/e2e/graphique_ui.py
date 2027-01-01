import json,sys,os,datetime,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
# Graphique d'un titre : bougies 1H 1J 1S 1M, tuiles, outils, zones déplacées, alertes, gardé par titre. Cours fictifs.
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
now=datetime.datetime.now(datetime.timezone.utc).isoformat(); today=datetime.date.today(); T='SGO.PA'
rnd=random.Random(4); days=[d for d in (today-datetime.timedelta(days=i) for i in range(20*365,-1,-1)) if d.weekday()<5]
v=[20.0]
for i in range(1,len(days)): v.append(max(5,20+i*0.011+9*math.sin(i/190)+3*math.sin(i/37)+rnd.gauss(0,0.5)))
k=75.08/v[-1]; v=[x*k for x in v]
daily=[dict(date=d.isoformat(),open=round(v[max(0,i-1)],3),close=round(c,3),high=round(max(c,v[max(0,i-1)])*1.008,3),low=round(min(c,v[max(0,i-1)])*0.992,3),volume=100000+(i*7919)%60000) for i,(d,c) in enumerate(zip(days,v))]
months=[]
for p in daily:
    if months and months[-1]['date'][:7]==p['date'][:7]:
        m=months[-1]; m.update(close=p['close'],high=max(m['high'],p['high']),low=min(m['low'],p['low']),volume=m['volume']+p['volume'])
    else: months.append(dict(p,date=p['date'][:7]+'-01'))
hours=[dict(p,date=f"{p['date']}T{h:02d}:00") for p in daily[-200:] for h in range(9,18)]
def historique(r):
    b=json.loads(r.request.post_data or '{}'); pts={'max':months,'heures':hours,'jours':daily}.get(b.get('range'),daily[-2600:])
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','points':pts} for t in b.get('tickers',[])}}))
js=lambda body: (lambda r: r.fulfill(status=200,content_type='application/json',body=body))
def quotes(r):
    b=json.loads(r.request.post_data or '{}'); r.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':75.08,'changePercent':0.4,'marketTime':now,'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (1440,900)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=os.environ.get('CHROME','/opt/pw-browsers/chromium'),args=['--no-sandbox']); pg=br.new_page(viewport={'width':W,'height':H}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',js('{}')); pg.route('**/api/donnees',lambda r: r.fulfill(status=404,body='')); pg.route('**/api/historique',historique); pg.route('**/api/stock-quotes',quotes)
    pg.set_default_timeout(8000); pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[{'date':'2026-05-20','amount':1}]} for t in json.loads(r.request.post_data or '{}').get('tickers',[])}}))); pg.route('**/api/agenda',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':[{'ticker':t,'date':'2027-02-18','when':None} for t in json.loads(r.request.post_data or '{}').get('tickers',[])],'official':None}))); pg.route('**/api/marche',js('{"indices":[]}')); pg.route('**/api/actus',js('{"news":{}}')); pg.route('**/api/benchmark-history',js('{"benchmarks":[],"errors":{}}'))
    seed(pg)
    def ouvre():
        pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(1200)
        pg.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]').first.click(); pg.locator('.title-chart canvas').first.wait_for(timeout=15000); pg.wait_for_timeout(600)
        pg.locator('.title-chart').scroll_into_view_if_needed(); pg.wait_for_timeout(200)
    ouvre(); dlg=pg.get_by_role('dialog'); box=pg.locator('[data-chart-box]'); tuiles=dlg.get_by_role('group',name='Repères du graphique'); dits=lambda: ' '.join(x.get_attribute('title') or '' for x in tuiles.locator('button').all())
    garde=lambda: json.loads(pg.evaluate("localStorage.getItem('noobtrack-traces')") or '{}').get(T,{})
    outil=lambda n: pg.get_by_role('toolbar').get_by_role('button',name=n,exact=True).click()
    P=lambda x,y: (lambda b:(b['x']+b['width']*x,b['y']+b['height']*y))(box.bounding_box())
    b=lambda n: dlg.get_by_role('button',name=n,exact=True)
    note=lambda: norm(dlg.get_by_role('img',name='une bougie = 1').get_attribute('aria-label')).replace('Une bougie','une bougie')
    dates=dlg.get_by_label('Prochaines dates'); dates.wait_for(); d=norm(dates.inner_text()); res['prochaines dates : résultats et dividende estimé']='18 février' in d and 'vers mai' in d
    res['ouvre en bougies 1 mois']=b('1M').get_attribute('aria-pressed')=='true' and 'une bougie = 1 mois' in note()
    res['tuiles : soutien et bande']='soutien' in dits()
    h0=box.bounding_box(); t=tuiles.locator('button:enabled').first; t.click(); pg.wait_for_timeout(200)
    res['tuile : clic = masqué']=t.get_attribute('aria-pressed')=='false'; h1=box.bounding_box(); t.click()
    res['tuile : le graphique ne bouge pas']=all(abs(h0[k]-h1[k])<1 for k in h0)
    pg.mouse.move(*P(.5,.4)); pg.wait_for_timeout(300)
    res['légende sous la souris']='%' in norm(pg.locator('.title-chart').inner_text())
    pg.mouse.wheel(0,-600); pg.wait_for_timeout(500); res['molette : retour à la vue de départ proposé']=dlg.get_by_role('button',name='↺ Vue de départ').count()==1
    dlg.get_by_role('button',name='↺ Vue de départ').click(); pg.wait_for_timeout(300)
    outil('Droite'); pg.mouse.click(*P(.3,.5)); pg.wait_for_timeout(100); res['droite : aide au 2e point']='deuxième point' in dlg.inner_text(); pg.mouse.click(*P(.5,.3)); pg.wait_for_timeout(300)
    res['droite gardée']=len(garde().get('droites',[]))==1; dlg.get_by_role('button',name='Rouge').click(); pg.wait_for_timeout(100); res['droite : couleur']=garde()['droites'][0].get('c')=='#D32F2F'
    dlg.get_by_role('button',name='Plus épais').click(); pg.wait_for_timeout(100); res['droite : plus épaisse']=garde()['droites'][0].get('w')==3
    outil('Canal'); [pg.mouse.click(*P(*q)) for q in ((.2,.6),(.4,.5),(.4,.35))]; pg.wait_for_timeout(300); res['canal gardé']=len(garde()['droites'])==2 and garde()['droites'][1].get('off',0)>0
    canal=lambda: garde()['droites'][1]; c0=canal(); pente=lambda c:(c['b']['v']-c['a']['v'])/(c['b']['t']-c['a']['t'])
    def glisse(de,vers): pg.mouse.move(*P(*de)); pg.mouse.down(); pg.mouse.move(*P(*vers),steps=5); pg.mouse.up(); pg.wait_for_timeout(250); return canal()
    pg.screenshot(path=f'{OUT}/graphique_canal.png')
    # Canal choisi : lignes de (.2,.6) à (.4,.5) et .15 plus haut ; carrés au milieu, ronds aux bouts
    c1=glisse((.3,.4),(.3,.3)); res['canal : le carré l’élargit, sa ligne du bas ne bouge pas']=c1['off']>c0['off']*1.3 and c1['a']==c0['a'] and c1['b']==c0['b']
    c2=glisse((.3,.55),(.3,.6)); res['canal : l’autre carré élargit de l’autre côté']=c2['off']>c1['off'] and abs(c2['a']['v']+c2['off']-c1['a']['v']-c1['off'])<.05 and abs(pente(c2)-pente(c1))<1e-12
    c3=glisse((.4,.25),(.4,.2)); res['canal : un rond de la ligne du haut l’incline, même largeur']=pente(c3)>pente(c2) and abs(c3['off']-c2['off'])<.001 and c3['a']==c2['a']
    c4=glisse((.3,.575),(.3,.05)); res['canal : ne se referme jamais']=c4['off']>0
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); pg.mouse.click(*P(.25,.625)); pg.wait_for_timeout(200)
    dlg.get_by_role('button',name='Canal plus étroit').click(); pg.wait_for_timeout(200); res['canal : − rétrécit']=0<canal()['off']<c2['off']
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); pg.mouse.click(*P(.25,.625)); c5=glisse((.45,.525),(.45,.6)); res['canal : une ligne le déplace en entier']=abs(c5['off']-c2['off'])<.001 and c5['a']['v']<c2['a']['v'] and abs((c5['b']['v']-c5['a']['v'])-(c2['b']['v']-c2['a']['v']))<.01
    for _ in range(3): pg.keyboard.press('Control+z'); pg.wait_for_timeout(150)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(200); res['Ctrl+Z annule le canal']=len(garde()['droites'])==1
    outil('Alerte de prix'); pg.mouse.click(*P(.6,.08)); pg.wait_for_timeout(200); a=garde().get('alertes',[]); res['alerte gardée, à la hausse']=len(a)==1 and a[0]['up'] is True
    pg.screenshot(path=f'{OUT}/graphique_outils.png')
    outil('Mesurer'); pg.mouse.click(*P(.3,.6)); pg.mouse.click(*P(.6,.3)); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/graphique_mesure.png'); pg.keyboard.press('Escape')
    pg.mouse.click(*P(.45,.45),button='right'); pg.wait_for_timeout(200); pg.get_by_role('menuitem',name='Zone autour de').click(); pg.wait_for_timeout(300)
    z=garde()['zones']['add']; res['clic droit : zone ajoutée']=len(z)==1 and 'à toi' in dits()
    pg.mouse.move(*P(.7,.45)); pg.mouse.down(); pg.mouse.move(*P(.7,.55),steps=4); pg.mouse.up(); pg.wait_for_timeout(300); z2=garde()['zones']['add'][0]
    res['zone déplacée à la souris']=z2['hi']<z[0]['hi'] and abs((z2['hi']-z2['lo'])-(z[0]['hi']-z[0]['lo']))<.05
    res['une zone se voit sélectionnée']='Glisse la zone' in dlg.inner_text()
    vert=dlg.get_by_role('button',name='Vert'); vert.click(); pg.wait_for_timeout(200); teinte=garde()['zones'].get('col'); vu=vert.get_attribute('aria-pressed')=='true'; dlg.get_by_role('button',name='Auto',exact=True).click(); pg.wait_for_timeout(200)
    res['zone : couleur choisie, gardée, puis automatique']=list((teinte or {}).values())[0]['c']=='#1E7A4C' and vu and 'col' not in garde()['zones'] and dlg.get_by_role('button',name='Auto',exact=True).count()==0
    larg=lambda q: q['hi']-q['lo']; dlg.get_by_role('button',name='Plus épais').click(); pg.wait_for_timeout(200); z3=garde()['zones']['add'][0]; dlg.get_by_role('button',name='Plus fin').click(); dlg.get_by_role('button',name='Plus fin').click(); pg.wait_for_timeout(200); z4=garde()['zones']['add'][0]
    res['zone : plus épaisse, puis plus fine']=larg(z3)>larg(z2)*1.2 and larg(z4)<larg(z2)*.85
    pg.keyboard.press('Delete'); pg.wait_for_timeout(200); res['Suppr enlève la zone']=not garde().get('zones',{}).get('add')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); 
    if not pg.get_by_role('dialog').count(): ouvre()
    b('Complet').click(); pg.wait_for_timeout(200); n=tuiles.locator('button').count(); b('Facile').click(); pg.wait_for_timeout(200); res['Complet montre au moins autant de zones']=n>=tuiles.locator('button').count()
    choix=dlg.get_by_label('Tracés à montrer')
    if choix.count():
        z=garde().get('zones'); choix.select_option('Les deux'); pg.wait_for_timeout(300); t=dlg.get_by_role('table',name='Écart entre les tracés'); res['tracés : les deux, avec le tableau des écarts']=t.count()==1 and 'Support 1' in t.inner_text() and 'pointillés' in note()
        t.scroll_into_view_if_needed(); pg.screenshot(path=f'{OUT}/graphique_ecarts.png')
        choix.select_option('Appli'); pg.wait_for_timeout(300); res['tracés : appli seule, choix gardé']=t.count()==0 and 'vidéo' not in dits() and '"whose":"Appli"' in pg.evaluate("localStorage.getItem('noobtrack-fiche-graphique')")
        choix.select_option('Tino'); pg.wait_for_timeout(300); res['tracés : retour à Tino, rien de changé']='vidéo' in dits() and garde().get('zones')==z; box.scroll_into_view_if_needed()
    else: res['tracés : choix présent']=False
    haut=lambda: pg.locator('.title-chart canvas').count(); aff=lambda: json.loads(pg.evaluate("localStorage.getItem('noobtrack-fiche-graphique')"))['show']
    res['un seul RSI : dans le graphique, sans bouton']=dlg.get_by_role('button',name='RSI',exact=True).count()==0 and dlg.get_by_label('Nombre de bougies du RSI').count()==1
    b('Volume').click(); pg.wait_for_timeout(300); off=aff()['volume']; muet='barres du bas' not in note(); b('Volume').click(); pg.wait_for_timeout(300); res['volume : se masque et revient, choix gardé']=not off and muet and aff()['volume'] and 'barres du bas' in note()
    vue=lambda: hash(box.screenshot()); allume=vue(); b('Contacts').click(); pg.wait_for_timeout(300); eteint=vue(); sans=aff()['marques']; b('Contacts').click(); pg.wait_for_timeout(300)
    res['contacts : flèches masquées d’un clic']=allume!=eteint and not sans and aff()['marques']
    traits=lambda: [x for x in garde().get('droites',[]) if x.get('ink')]; r=box.bounding_box(); X=lambda k: r['x']+r['width']*k; H=lambda k: r['y']+r['height']*k
    b('Stylo').click(); pg.mouse.move(X(.55),H(.62)); pg.mouse.down()
    for k in range(1,16): pg.mouse.move(X(.55+k*.015),H(.62+(.1 if k%8>3 else 0)+k*.002))
    pg.mouse.up(); pg.wait_for_timeout(300); un=traits(); pg.keyboard.press('Escape')
    pg.mouse.click(X(.55),H(.62)); pg.wait_for_timeout(300); choisi=dlg.get_by_role('group',name='Tracé sélectionné').count()==1 and 'stylo' in dlg.get_by_role('group',name='Tracé sélectionné').inner_text(); pg.keyboard.press('Delete'); pg.wait_for_timeout(300)
    res['stylo : dessine, se choisit, se supprime']=len(un)==1 and len(un[0]['ink'])>4 and choisi and not traits()
    for u,w in (('1H','heure'),('1J','jour'),('1S','semaine')):
        b(u).click(); pg.wait_for_timeout(1200); res[f'bougies {u}']=f'une bougie = 1 {w}' in note() and b(u).get_attribute('aria-pressed')=='true'
        pg.screenshot(path=f'{OUT}/graphique_{u}.png')
    dlg.get_by_role('button',name='Signaux').click(); pg.wait_for_timeout(300); res['figures : cartes']=dlg.get_by_role('region',name='Signaux du graphique').count()==1
    dlg.get_by_text('Voir le backtest de toutes les figures').wait_for(timeout=30000); res['figures : backtest du titre']=True
    dlg.get_by_role('button',name='Mes ordres').click(); pg.wait_for_timeout(200); res['mes ordres : PRU']='PRU 77,46' in norm(dlg.inner_text())
    b('Moyennes').click(); b('M30').click(); b('M200').click(); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/graphique_moyennes.png')
    res['moyennes : M30 allumée, M200 éteinte, plus de menu Affichage']=b('M30').get_attribute('aria-pressed')=='true' and b('M200').get_attribute('aria-pressed')=='false' and dlg.get_by_role('button',name='Affichage').count()==0
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); res['moyennes : Échap ferme la liste, pas la fiche']=b('M30').count()==0 and dlg.count()==1
    vu=pg.viewport_size; pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(500); res['téléphone : le graphique garde toute la largeur']=dlg.locator('.title-chart').bounding_box()['width']>280; pg.set_viewport_size(vu); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(1200); ouvre(); b('Moyennes').click(); res['tout est gardé après relance']=len(garde()['droites'])==1 and len(garde()['alertes'])==1 and b('1S').get_attribute('aria-pressed')=='true' and b('M30').get_attribute('aria-pressed')=='true'
    m=pg.locator('aside nav button').first.bounding_box(); r=dlg.bounding_box(); res['fiche : une page à côté du menu, sans flou']=r['x']>=m['x']+m['width'] and r['height']>=pg.viewport_size['height']-2 and pg.locator('.backdrop-blur-sm').count()==0
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Investissements")')).click(); pg.wait_for_timeout(500); res['fiche : le menu la quitte']=dlg.count()==0
    # Une alerte atteinte se voit dans « À regarder aujourd'hui »
    pg.evaluate("(t)=>localStorage.setItem('noobtrack-traces',JSON.stringify({[t]:{droites:[],alertes:[{v:75.1,up:true,d:'2020-01-01'},{v:1,up:false,d:'2020-01-01'},{v:%s,up:%s,d:'%s'}]}}))" % (daily[-1]['close'],'true',daily[-3]['date']),T); pg.reload(); pg.wait_for_timeout(1200); pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(2500)
    r=pg.get_by_role('region',name='À regarder aujourd’hui'); res['alerte atteinte dans « À regarder aujourd’hui »']='alerte' in norm(r.inner_text())
    res['aucune erreur']=not errs; br.close()
for k,x in res.items(): print('OK' if x else 'KO',k)
if errs: print(errs[:3])
