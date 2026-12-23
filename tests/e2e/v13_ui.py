# 1.6.3 : watchlist, 11 grands secteurs avec détail européen, PRU saisi et cours automatiques d'un PER lu par relevé. Données fictives.
import json, os, datetime
from playwright.sync_api import sync_playwright
from seed import seed
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
today=datetime.date.today(); now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
ISIN_ETF='IE00BFNM3G45'
def quotes(route):
    b=json.loads(route.request.post_data or '{}'); out=[]
    for t in (b.get('tickers') or []):
        out.append({'ticker':t,'price':(50.0 if t=='AI.PA' else 100.0),'changePercent':(1.5 if t=='AI.PA' else -0.5),'marketTime':now,'resolvedSymbol':t,'currency':'EUR'})
    for i in (b.get('isins') or []):
        if i==ISIN_ETF: out.append({'ticker':'','isin':i,'price':11.0,'changePercent':0.8,'marketTime':now,'resolvedSymbol':'XYZ.DE','currency':'EUR'})
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':out}))
def historique(route):
    b=json.loads(route.request.post_data or '{}'); out={}
    for t in b.get('tickers',[]):
        pts=[]
        for k in range(400,-1,-1):
            d=today-datetime.timedelta(days=k)
            if d.weekday()>=5: continue
            c=100.0
            if t=='AI.PA': c=40.0 if k>=365 else (50.0 if k>100 else 55.0)
            if t=='EXV1.DE' and k<30: c=97.0
            if t=='EXH5.DE' and k<30: c=101.0
            pts.append({'date':d.isoformat(),'close':c,'high':c,'low':c,'volume':None})
        out[t]={'currency':'EUR','points':pts}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
def dividends(route):
    b=json.loads(route.request.post_data or '{}')
    r={t:{'currency':'EUR','dividends':([{'date':(today-datetime.timedelta(days=60)).isoformat(),'amount':1.0}] if t=='AI.PA' else [])} for t in b.get('tickers',[])}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':r}))
def search(route):
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':[{'symbol':'AI.PA','name':'Air Exemple','type':'Action','exchange':'PAR'}]}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',quotes); pg.route('**/api/historique',historique); pg.route('**/api/dividends',dividends); pg.route('**/api/search',search)
    pg.route('**/api/marche',lambda r: r.fulfill(status=200,content_type='application/json',body='{"indices":[]}'))
    pg.route('**/api/flux',lambda r: r.fulfill(status=200,content_type='application/json',body='{"items":[]}'))
    pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}'))
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        y=seed(pg)
        # Un PER lu par relevé (fictif) : un ETF avec ISIN et un fonds non coté.
        st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
        stmt={'date':f'{y}-12-01','contract':'MATLA','paidIn':1500,'value':2000,'lines':[{'name':'PD-ISHARES MSCI USA ETF','isin':ISIN_ETF,'units':100,'value':1000},{'name':'FONDS PRIVE EXEMPLE','units':10,'value':1000}],'payments':[],'balanced':True,'sumLines':2000}
        s['brokerEnvelopes'].append({'id':'per1','name':'PER exemple','kind':'PER','cash':0,'statements':[stmt]})
        s['holdings']+= [dict(id='hp1',name='PD-ISHARES MSCI USA ETF',ticker=ISIN_ETF,isin=ISIN_ETF,type='ETF',sectors=[],regions=[],qty=100,pru=7.5,price=10,manualPrice=10,dividend=0,envelopeId='per1'),
                         dict(id='hp2',name='FONDS PRIVE EXEMPLE',ticker='UC-FONDS-PRIVE-EXEMPLE',type='Fonds',sectors=[],regions=[],qty=10,pru=75,price=100,manualPrice=100,dividend=0,envelopeId='per1')]
        s['brokerOrders']+= [dict(id='op1',envelopeId='per1',ticker=ISIN_ETF,name='PD-ISHARES MSCI USA ETF',isin=ISIN_ETF,side='buy',qty=100,price=7.5,fees=0,ttf=0,date=f'{y}-12-01',initial=True),
                             dict(id='op2',envelopeId='per1',ticker='UC-FONDS-PRIVE-EXEMPLE',name='FONDS PRIVE EXEMPLE',side='buy',qty=10,price=75,fees=0,ttf=0,date=f'{y}-12-01',initial=True)]
        pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(1500)
        # Watchlist
        pg.get_by_role('button',name='Analyser un titre').first.click(); pg.wait_for_timeout(2000)
        w=pg.get_by_role('region',name='Ma watchlist')
        res['watchlist : état vide utile']='Aucun titre suivi' in norm(w.inner_text())
        w.get_by_role('button',name='+ Suivre un titre').click(); pg.wait_for_timeout(200)
        w.get_by_role('combobox').fill('air'); pg.wait_for_timeout(900)
        pg.get_by_role('option').first.click(); pg.wait_for_timeout(2500)
        t=norm(w.inner_text())
        res['watchlist : titre ajouté']='Air Exemple' in t and 'AI.PA' in t
        res['watchlist : cours, jour, 1 an']='50,00 €' in t and '+1,50 %' in t and '+25,0 %' in t
        res['watchlist : MM200 et rendement']='en dessous' in t and '2,0 %' in t  # refonte : l’écart exact est dans la bulle
        w.get_by_text('Air Exemple').click(); pg.wait_for_timeout(1500)
        res['watchlist : fiche ouverte']=pg.get_by_role('dialog').count()==1 and 'Suivi depuis le' in norm(pg.get_by_role('dialog').inner_text())
        pg.screenshot(path=f'{OUT}/v13_watchlist_fiche.png')
        pg.get_by_role('button',name='Terminé').click(); pg.wait_for_timeout(300)
        w.screenshot(path=f'{OUT}/v13_watchlist.png')
        pg.reload(); pg.wait_for_timeout(1200); pg.get_by_role('button',name='Analyser un titre').first.click(); pg.wait_for_timeout(1500)
        res['watchlist : gardée après rechargement']='Air Exemple' in norm(pg.get_by_role('region',name='Ma watchlist').inner_text())
        pg.get_by_role('button',name='Ne plus suivre Air Exemple').click(); pg.wait_for_timeout(300)
        res['watchlist : ✕ retire']='Aucun titre suivi' in norm(pg.get_by_role('region',name='Ma watchlist').inner_text())
        # Secteurs : 11 des deux côtés, Finance européenne déroulante
        pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(2500)  # refonte : le Marché du jour reste sur la séance
        pg.get_by_role('button',name='1 mois',exact=True).first.click(); pg.wait_for_timeout(1500)
        r=pg.get_by_role('region',name='Où va l’argent en ce moment')
        tables=r.locator('table')
        res['secteurs : 11 et 11']=tables.count()==2 and tables.nth(0).locator('tbody tr').count()==11 and tables.nth(1).locator('tbody tr').count()==11
        fin=tables.nth(0).locator('tr[aria-expanded]').filter(has_text='Finance')
        res['secteurs : Finance Europe = 3 fonds']='· 3' in norm(fin.inner_text())
        fin.click(); pg.wait_for_timeout(300)
        tt=norm(tables.nth(0).inner_text())
        res['secteurs : détail déroulé']=all(x in tt for x in ['Banques','Assurance','Services financiers']) and tables.nth(0).locator('tbody tr').count()==14
        r.screenshot(path=f'{OUT}/v13_secteurs.png')
        # PER : cours automatique de l’ETF, fonds non coté inchangé, PRU saisi
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='actualiser',exact=True).first.click(); pg.wait_for_timeout(2500)
        pg.locator('button[title="Ouvrir PER exemple et ses lignes"]').click(); pg.wait_for_timeout(800)  # refonte : vue d’un compte
        t=norm(pg.inner_text('main'))
        res['PER : ETF au cours de Bourse (11 €)']='1 100,00 €' in t and '11,00 €' in t
        res['PER : fonds non coté garde le relevé']='1 000,00 €' in t
        res['PER : PRU estimé signalé']='PRU estimé' in t
        pg.get_by_role('button',name='Plus d’actions pour PD-ISHARES MSCI USA ETF').click(); pg.wait_for_timeout(200)
        pg.get_by_role('menuitem',name='Saisir le PRU').click(); pg.wait_for_timeout(300)
        d=pg.get_by_role('dialog'); d.get_by_label('PRU en euros').fill('12,5'); pg.wait_for_timeout(200)
        res['PRU : aperçu de la plus-value']='−12,00 %' in norm(d.inner_text())
        d.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(500)
        row=pg.locator('tr').filter(has_text='PD-ISHARES MSCI USA ETF').first; rt=norm(row.inner_text())
        res['PRU : ligne à −12 %']='−12,00 %' in rt and 'PRU 12,50 €' in rt and 'PRU estimé' not in rt
        pg.screenshot(path=f'{OUT}/v13_per_pru.png')
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
