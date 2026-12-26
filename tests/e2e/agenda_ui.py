# Page « Agenda » : filtres, titres de l'utilisateur, secteurs, Yahoo indisponible. Dates fictives.
import json,sys,os,datetime,glob; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, page_marche
from playwright.sync_api import sync_playwright
CHROME=next((p for p in ['/usr/bin/google-chrome',*glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome')] if os.path.exists(p)),None)
res={}; errs=[]; asked=[]; today=datetime.date.today(); down={'on':False}
D=lambda n:(today+datetime.timedelta(days=n)).isoformat()
def js(r,b): r.fulfill(status=200,content_type='application/json',body=json.dumps(b))
YAHOO=[('JPM',3,'before'),('BAC',4,None),('GS',5,None),('BNP.PA',6,None),('NFLX',9,'after'),('SGO.PA',12,None),('VIE.PA',60,None)]
def agenda(r):
    asked.append(json.loads(r.request.post_data)['tickers'])
    js(r,{'results':None,'official':None} if down['on'] else {'results':[{'ticker':t,'date':D(n),'when':w} for t,n,w in YAHOO],'official':{'updated':'2099-01-01','results':[],'events':[{'date':D(1),'kind':'taux','name':'Taux de la BCE','when':'décision à 14 h 15'}]}})
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: js(r,{})); pg.route('**/api/agenda',agenda)
    seed(pg)
    nav=lambda: (page_marche(pg,'Agenda'), pg.wait_for_timeout(900))
    card=lambda n: pg.get_by_role('region',name=n).inner_text()
    nav()
    res['bandeau : prochaine date']='demain' in card('Prochaine grosse date') and 'Taux de la BCE' in card('Prochaine grosse date')
    res['bandeau : prochain titre']='Saint-Gobain' in card('Prochaine grosse date')
    res['demande : tes actions, pas les ETF']='SGO.PA' in asked[-1] and 'NVDA' in asked[-1] and 'CW8.PA' not in asked[-1]
    res['liste complète']=all(x in card('À venir') for x in ['Résultats JPMorgan','avant l’ouverture de Wall Street','Dans tes titres'])
    pg.get_by_role('button',name='Tes titres',exact=True).click()
    res['filtre tes titres']='Saint-Gobain' in card('À venir') and 'Veolia' in card('À venir') and 'JPMorgan' not in card('À venir')
    own=card('Résultats de tes titres')
    res['tes titres en premier, triés par date']=own.index('Saint-Gobain')<own.index('Veolia') and 'dans 12 jours' in own
    res['tes titres : sans date caché au départ']='Date pas encore trouvée' not in own
    pg.get_by_role('region',name='Résultats de tes titres').get_by_role('button',name='Voir l').click()
    own=card('Résultats de tes titres')
    res['tes titres : sans date seulement là']='Date pas encore trouvée' in own and 'Pas de date' not in card('Résultats par secteur')+card('À venir')
    pg.get_by_role('button',name='Taux et économie',exact=True).click()
    res['filtre taux']='Taux de la BCE' in card('À venir') and 'JPMorgan' not in card('À venir')
    s=card('Résultats par secteur')
    res['secteur sans aucune date masqué']='Énergie' not in s
    res['secteur : trois puis le reste']='Goldman Sachs' in s and 'BNP Paribas' not in s and 'Visa' not in s
    pg.get_by_role('button',name='Voir 1 de plus').click()
    res['secteur déplié']='BNP Paribas' in card('Résultats par secteur')
    n=len(asked); pg.reload(); pg.wait_for_timeout(1200); nav()
    res['pas relu dans la demi-journée']=len(asked)==n
    pg.evaluate("localStorage.removeItem('noobtrack-agenda')"); down['on']=True; pg.reload(); pg.wait_for_timeout(1200); nav()
    res['Yahoo indisponible : dit, dates officielles là']='n’ont pas pu être lues' in card('Résultats par secteur') and 'Taux de la Fed' in card('Prochaine grosse date')
    res['aucune erreur']=not errs
    br.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
print(errs)
