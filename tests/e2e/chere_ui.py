import json,re,sys,os,datetime,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
# « Chère ou pas ? » : bandeau, zones, alerte, repères, simulateur, case Prix, ligne Valorisation. Cours et comptes fictifs.
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
now=datetime.datetime.now(datetime.timezone.utc).isoformat(); today=datetime.date.today(); T='SGO.PA'
days=[d for d in (today-datetime.timedelta(days=i) for i in range(20*365,-1,-1)) if d.weekday()<5]
v=[20*1.065**(i/261)*(1+0.12*math.sin(i/150)) for i in range(len(days))]; k=75.08/v[-1]*1.0; v=[x*k for x in v]
daily=[dict(date=d.isoformat(),open=round(v[max(0,i-1)],3),close=round(c,3),high=round(c*1.008,3),low=round(c*0.992,3),volume=100000) for i,(d,c) in enumerate(zip(days,v))]
months=[]
for p in daily:
    if months and months[-1]['date'][:7]==p['date'][:7]: m=months[-1]; m.update(close=p['close'],high=max(m['high'],p['high']),low=min(m['low'],p['low']))
    else: months.append(dict(p,date=p['date'][:7]+'-01'))
body=lambda r: json.loads(r.request.post_data or '{}')
send=lambda r,x: r.fulfill(status=200,content_type='application/json',body=json.dumps(x))
historique=lambda r: send(r,{'results':{t:{'currency':'EUR','points':[dict(p,close=4.2) for p in daily[-20:]] if t=='^TNX' else {'max':months,'jours':daily}.get(body(r).get('range'),daily[-2600:])} for t in body(r).get('tickers',[])}})
quotes=lambda r: send(r,{'quotes':[{'ticker':t,'price':75.08,'changePercent':0.4,'marketTime':now,'currency':'EUR','resolvedSymbol':t} for t in body(r).get('tickers',[])]})
Y=today.year; years=[{'end':f'{y}-12-31','eps':3*1.05**(y-Y+1),'fcf':2.6*1.05**(y-Y+1),'ocf':5*1.05**(y-Y+1),'bv':30} for y in range(Y-12,Y)]
value={'name':'Fictif','sector':'Industrials','industry':'Building','currency':'EUR','accounts':'EUR','years':years,'ttm':None,'balance':[{'end':f'{Y-1}-12-31','netDebt':8e9,'currentAssets':1e10,'liabilities':2e10}],'sources':['yahoo'],'checked':0}
W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (1440,900)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=os.environ.get('CHROME','/opt/pw-browsers/chromium'),args=['--no-sandbox']); pg=br.new_page(viewport={'width':W,'height':H}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: send(r,{})); pg.route('**/api/donnees',lambda r: r.fulfill(status=404,body='')); pg.route('**/api/historique',historique); pg.route('**/api/stock-quotes',quotes); pg.route('**/api/valorisation',lambda r: send(r,value))
    pg.route('**/api/dividends',lambda r: send(r,{'results':{t:{'currency':'EUR','dividends':[{'date':f'{y}-06-04','amount':round(1.5*1.05**(y-Y),3)} for y in range(Y-11,Y+1)],'splits':[]} for t in body(r).get('tickers',[])}}))
    pg.set_default_timeout(8000); seed(pg)
    def ouvre(nom):
        pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(1000); pg.locator(f'button[title^="Ouvrir la fiche de {nom}"]').first.click(); pg.locator('.title-chart canvas').first.wait_for(timeout=15000); pg.wait_for_timeout(700)
    ouvre('Saint-Gobain'); dlg=pg.get_by_role('dialog'); txt=lambda: norm(dlg.inner_text())
    coup=norm(dlg.get_by_role('tablist',name='La fiche').inner_text()); res['onglet Prix : son avis']='Prix' in coup and any(w in coup for w in ('Habituel','dessus','dessous','Plutôt','partagés'))
    tuiles=' '.join(b.get_attribute('title') or '' for b in dlg.get_by_role('group',name='Repères du graphique').locator('button').all()); res['tuile : une seule ligne Valorisation']=tuiles.count('Valorisation :')==1
    dlg.get_by_role('tablist',name='La fiche').get_by_role('tab',name='Prix').click(); band=dlg.get_by_role('region',name='Chère ou pas ?'); band.wait_for()
    res['bandeau : mot et cours']='75,08 €' in norm(band.inner_text()) and 'repères' in norm(band.inner_text())
    res['une information, pas un signal']='Une information, pas un signal.' in txt()
    zones=dlg.get_by_role('region',name='Zones de prix'); res['zones et marge']='Zone 1' in zones.inner_text() and 'Avec une marge de sécurité' in zones.inner_text()
    res['zones : jamais une revente plus chère que l’achat']=norm(zones.inner_text()).count('et une revente à')>=1 and all(float(x.replace(',','.'))<=75.08/years[-1]['eps'] for x in re.findall(r'et une revente à ([0-9,]+) fois',norm(zones.inner_text())))
    z=zones.get_by_role('button',name='Créer une alerte').first; z.click(); a=json.loads(pg.evaluate("localStorage.getItem('noobtrack-traces')"))[T]['alertes']; res['alerte créée, à la baisse']=len(a)==1 and a[0]['up'] is False and a[0]['v']<75.08
    zones.get_by_role('button',name='Alerte à').first.click(); res['alerte retirée']=T not in json.loads(pg.evaluate("localStorage.getItem('noobtrack-traces')"))
    n=norm(dlg.get_by_role('heading',name='repère').first.inner_text()); dlg.get_by_role('switch',name='Compter : Dividende').click(); res['repère coupé : tout se recalcule']=norm(dlg.get_by_role('heading',name='repère').first.inner_text())!=n and ('la dit' in n or 'la disent' in n) and 'd’après 4 repères' in norm(band.inner_text())
    dlg.get_by_role('button',name='10 ans',exact=True).click(); b=dlg.get_by_role('img',name='Cours de Saint-Gobain').bounding_box(); pg.mouse.move(b['x']+b['width']/2,b['y']+100); res['courbe : prix sous la souris']='tendance' in txt() and ': cours' in txt()
    pg.screenshot(path=f'{OUT}/chere_{W}.png')
    res['la page ne déborde pas']=dlg.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    dlg.get_by_role('tab',name='Pourquoi').click()
    try: dlg.get_by_text('4,2').first.wait_for(timeout=8000)  # le taux américain arrive après le reste
    except Exception: pass
    res['pourquoi : bénéfice et taux']='a augmenté de 5,0 % par an' in txt() and '4,2 %' in txt()
    dlg.get_by_role('tab',name='Simuler mon objectif').click(); p0=txt(); dlg.get_by_label('Rendement visé par an').fill('5'); pg.wait_for_timeout(200); res['simulateur : le prix change']=txt()!=p0 and 'Prix pour atteindre ce rendement' in txt()
    dlg.get_by_role('button',name='Terminé').click(); ouvre('Amundi MSCI World')
    res['ETF : ni Entreprise ni Prix, son avis à côté du graphique']=dlg.get_by_role('tab',name='Prix').count()==0 and dlg.get_by_role('tab',name='Entreprise').count()==0 and 'Soutiens et plafonds' in txt()
    pg.evaluate("([t,d])=>localStorage.setItem('noobtrack-traces',JSON.stringify({[t]:{droites:[],alertes:[{v:75,up:true,d}]}}))",[T,daily[-3]['date']]); pg.reload(); pg.wait_for_timeout(1200); pg.get_by_role('button',name='Mes titres').first.click(); jour=pg.get_by_role('region',name='À regarder aujourd’hui')
    l=jour.get_by_role('button').filter(has_text='Saint-Gobain'); l.filter(has_text='prix habituel').wait_for(); res['à regarder aujourd’hui : le signe puis le prix']='ton alerte' in norm(l.inner_text()) and 'Prix :' in l.inner_text()
    res['à regarder aujourd’hui : pas de prix pour un ETF']='Prix :' not in ''.join(x.inner_text() for x in jour.get_by_role('button').filter(has_text='Amundi').all())
    br.close()
for a,b in res.items(): print('OK' if b else 'KO',a)
print('erreurs',errs); sys.exit(1 if errs or not all(res.values()) else 0)
