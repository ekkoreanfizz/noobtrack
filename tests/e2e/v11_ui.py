# 1.6.1 : tuiles « en bref » d'Investissements, courbe en euros, résumé de la semaine. Données fictives.
import json, os, datetime
from playwright.sync_api import sync_playwright
from seed import seed
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
today=datetime.date.today(); now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
PCT={'SGO':2.0,'CW8':-0.5}
def quotes(route):
    b=json.loads(route.request.post_data or '{}')
    out=[{'ticker':t,'price':100.0,'changePercent':PCT.get(t.split('.')[0],-0.5),'marketTime':now,'resolvedSymbol':t if '.' in t else t+'.PA','currency':'EUR'} for t in (b.get('tickers') or [])]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':out}))
def marche(route):
    ix=[('cac','CAC 40',-0.4,7300),('sp','S&P 500',-0.9,6500),('vix','Indice de peur (VIX)',5,22)]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'indices':[{'id':a,'label':b,'changePercent':c,'price':d,'marketTime':now} for a,b,c,d in ix]}))
# Sur la semaine : Saint-Gobain +5 %, BESI −4 %, CAC 40 +1 %.
WEEK={'SGO.PA':1.05,'BESI.AS':0.96,'^FCHI':1.01,'^GSPC':0.98}
def historique(route):
    b=json.loads(route.request.post_data or '{}'); out={}
    for t in b.get('tickers',[]):
        pts=[]
        for k in range(120,-1,-1):
            d=today-datetime.timedelta(days=k)
            if d.weekday()>=5: continue
            pts.append({'date':d.isoformat(),'close':100.0*(WEEK.get(t,1.0) if k<7 else 1),'high':100,'low':100,'volume':None})
        out[t]={'currency':'EUR','points':pts}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',quotes); pg.route('**/api/marche',marche); pg.route('**/api/historique',historique)
    pg.route('**/api/flux',lambda r: r.fulfill(status=200,content_type='application/json',body='{"items":[]}'))
    pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}'))
    pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body='{"results":{}}'))
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2500)
        k=pg.get_by_label('En bref'); kt=norm(k.inner_text()) if k.count() else ''
        res['investissements : 4 tuiles']=all(x in kt for x in ['Plus-value latente','Aujourd’hui','Ce mois-ci','Dividendes '])
        res['tuile plus-value : sur X € investis']='investis' in kt
        res['tuile du jour : CAC 40 et meilleure ligne']='CAC 40 −0,4 %' in kt and 'meilleure : Saint-Gobain +2,0 %' in kt
        t=norm(pg.inner_text('main'))
        res['en-tête : liquidités à placer']='de liquidités à placer' in t
        res['en-tête : petit lien actualiser']=pg.get_by_role('button',name='actualiser').count()>=1 and pg.get_by_role('button',name='Actualiser les cours').count()==0
        res['boutons gardés']=pg.get_by_role('button',name='+ Nouvel ordre').count()==1 and pg.get_by_role('button',name='Versements programmés').count()==1
        pg.screenshot(path=f'{OUT}/v11_investissements_kpi.png',clip={'x':0,'y':0,'width':1440,'height':520})
        pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(2500)  # 1.7.1 : onglet Semaine
        s=pg.get_by_role('region',name='La semaine'); st=norm(s.inner_text()) if s.count() else ''
        res['semaine : section présente']=bool(st)
        res['semaine : CAC 40 +1 %']='CAC 40\n+1,0 %' in st or 'CAC 40 +1,0 %' in st
        res['semaine : Saint-Gobain en tête, BESI en baisse']='Saint-Gobain' in st and 'BESI' in st and st.find('Saint-Gobain')<st.find('BESI')
        res['semaine : tes placements']='Tes placements :' in st and 'sur la semaine' in st
        res['semaine : avant les secteurs']=0<norm(pg.inner_text('main')).find('La semaine')<norm(pg.inner_text('main')).find('Où va l’argent')
        s.screenshot(path=f'{OUT}/v11_semaine.png')
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
