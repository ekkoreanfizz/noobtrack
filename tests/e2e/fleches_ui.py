import json,sys,os,datetime,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
# Flèches entre les fiches des titres (souris et clavier, onglet gardé) et graphique agrandi. Cours fictifs.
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
    pg.set_default_timeout(8000); pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[]} for t in json.loads(r.request.post_data or '{}').get('tickers',[])}}))); pg.route('**/api/marche',js('{"indices":[]}')); pg.route('**/api/actus',js('{"news":{}}')); pg.route('**/api/benchmark-history',js('{"benchmarks":[],"errors":{}}'))
    seed(pg)
    pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(1200)
    pg.locator('button[title^="Ouvrir la fiche de"]').first.click(); pg.locator('.title-chart canvas').first.wait_for(timeout=15000); pg.wait_for_timeout(600)
    dlg=pg.get_by_role('dialog'); nom=lambda: dlg.locator('h2').first.inner_text(); nav=dlg.get_by_role('group',name='Changer de titre')
    un=nom(); res['compteur']=norm(nav.inner_text()).startswith('1 / '); n=int(nav.inner_text().split('/')[1])
    # Colonne des titres : repliée au départ dans une petite fenêtre, gardée d'un titre à l'autre.
    liste=pg.get_by_role('navigation',name='Liste des titres'); DE='button[title]:not([title="Voir toutes les cartes"])'; titres=liste.get_by_role('region',name='Mes titres').locator(DE); large=lambda: round(pg.locator('.title-chart').first.bounding_box()['width']); w0=large(); res['liste fermée au départ']=liste.count()==0
    dlg.get_by_role('button',name='Liste',exact=True).click(); pg.wait_for_timeout(500); w1=large()
    res['liste ouverte, graphique ajusté']=titres.count()==n and w1<w0-150 and '%' in liste.inner_text()
    pg.evaluate("document.querySelector('[role=dialog]').dataset.meme='1'")
    titres.nth(2).click(); pg.wait_for_timeout(1000); res['liste : la fenêtre reste, seul le contenu change']=pg.evaluate("document.querySelector('[role=dialog]').dataset.meme==='1' && !document.querySelector('[data-held]')"); res['liste : un clic change de titre']=nom()!=un and nav.inner_text().startswith('3 /') and liste.count()==1
    pg.screenshot(path=os.path.join(OUT,'fiche_liste.png')); titres.first.click(); pg.wait_for_timeout(700)
    liste.get_by_role('button',name='Replier la liste').click(); pg.wait_for_timeout(500); res['liste cachée : toute la largeur']=liste.count()==0 and abs(large()-w0)<=2
    nav.get_by_role('button',name='Titre suivant').click(); pg.wait_for_timeout(500); deux=nom()
    res['flèche : titre suivant']=deux!=un and nav.inner_text().startswith('2 /')
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500)
    res['clavier : titre suivant']=nom() not in (un,deux) and nav.inner_text().startswith('3 /')
    # Un ETF n'a pas d'onglet : l'onglet choisi sur une action revient à l'action suivante.
    onglets=dlg.get_by_role('tab'); pas=2
    def action():
        global pas
        pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500); pas+=1
        while not onglets.count(): pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500); pas+=1
        return nom()
    une=action(); onglets.nth(1).click(); choisi=dlg.locator('[role=tab][aria-selected=true]').inner_text().split('\n')[0]
    autre=action(); res['onglet gardé']=autre!=une and dlg.locator('[role=tab][aria-selected=true]').inner_text().split('\n')[0]==choisi
    for _ in range(pas%n): pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(200)
    pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(200)
    res['fait le tour']=nav.inner_text()==f'{n} / {n}'
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300); (onglets.first.click() if onglets.count() else None); pg.locator('.title-chart canvas').first.wait_for(timeout=15000); pg.wait_for_timeout(500)
    res['retour au premier']=nom()==un
    pg.screenshot(path=f'{OUT}/fleches.png'); h=pg.locator('.title-chart').bounding_box()['height']
    dlg.get_by_role('button',name='Agrandir').click(); pg.wait_for_timeout(700); g=pg.locator('.title-chart').bounding_box()
    res['graphique agrandi']=g['height']>h+100 and g['width']>W*.95 and g['y']+g['height']<=H
    c=pg.locator('.title-chart canvas').first.bounding_box(); res['bougies à la bonne taille']=pg.locator('[data-chart-box]').bounding_box()['height']>h+100
    pg.screenshot(path=f'{OUT}/graphique_agrandi.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    res['Échap : retour à la fiche']=dlg.count()==1 and abs(pg.locator('.title-chart').bounding_box()['height']-h)<2
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500); res['Échap encore : fiche fermée']=dlg.count()==0
    # La liste est aussi à côté d'un titre suivi, et passe des titres suivis à ceux qu'on a.
    pg.evaluate("localStorage.setItem('noobtrack-watchlist',JSON.stringify([{symbol:'AI.PA',name:'Air Exemple',type:'Action',added:'2026-12-01'}]));localStorage.setItem('noobtrack-colonne-titres','1')"); pg.reload(); pg.wait_for_timeout(1200)
    pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(1000); res['page : la colonne remplace les onglets']=liste.count()==1 and pg.get_by_role('tab',name='Watchlist').count()==0 and liste.get_by_role('combobox').count()==1; liste.get_by_role('button',name='Watchlist').click(); pg.wait_for_timeout(1000)
    pg.get_by_role('region',name='Ma watchlist').locator('button[title^="Ouvrir la fiche de"]').first.click(); pg.wait_for_timeout(1200)
    suivi=liste.get_by_role('region',name='Watchlist'); res['titre suivi : liste ouverte, gardée après rechargement']=nom()=='Air Exemple' and suivi.locator('[aria-current]').inner_text().startswith('Air Exemple')
    pg.evaluate("document.querySelector('[role=dialog]').dataset.meme='1'"); titres.nth(1).click(); pg.wait_for_timeout(1200)
    res['du titre suivi à un titre détenu']=nom()==deux and nav.inner_text().startswith('2 /') and 'PRU' in dlg.inner_text() and pg.evaluate("document.querySelector('[role=dialog]').dataset.meme==='1'")
    suivi.locator('button[title="Air Exemple"]').click(); pg.wait_for_timeout(1000); res['et retour']=nom()=='Air Exemple'
    liste.get_by_role('button',name='Entreprises notées').click(); pg.wait_for_timeout(600); res['un titre de la colonne ramène à la page']=dlg.count()==0 and pg.locator('h1').last.inner_text()=='Entreprises notées'
    titres.first.click(); pg.locator('.title-chart canvas').first.wait_for(timeout=15000); res['depuis la page : ouvre la fiche']=nom()==un and liste.count()==1
    liste.get_by_role('button',name='Replier la liste').click(); pg.wait_for_timeout(300); res['repliée : la fiche reste']=dlg.count()==1 and liste.count()==0; dlg.get_by_role('button',name='Liste',exact=True).click()
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400); pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(800); res['Investissements : pas de colonne sans fiche']=liste.count()==0; print(errs); br.close()
res['aucune erreur']=not errs
for k,v in res.items(): print('OK ' if v else 'KO ',k)
sys.exit(0 if all(res.values()) else 1)
