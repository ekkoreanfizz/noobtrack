# Bilan du premier mois : comptes remplis les premiers jours, ligne vendue, retraits. Chiffres inventés. Captures : CAPTURES=dossier.
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
C=os.environ.get('CAPTURES'); res={}; errs=[]
def norm(t): return ' '.join(t.replace('\u202f',' ').replace('\xa0',' ').split())
NOW='2026-12-31T18:00:00'
LINES=[('a','Alpha Énergie','ALP',0,60),('b','Bêta Santé','BET',40,120),('c','Gamma Logiciels','GAM',50,90)]
PX={'ALP':[('2026-12-01',66),('2026-12-11',65),('2026-12-18',62),('2026-12-31',50)],'BET':[('2026-12-01',118),('2026-12-11',120),('2026-12-31',114)],'GAM':[('2026-12-01',88),('2026-12-11',90),('2026-12-31',93)]}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1620,'height':860}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(30000); pg.clock.set_fixed_time(NOW)
    pg.route('**/api/historique',lambda r: r.fulfill(json={'results':{t:{'points':[{'date':d,'close':c,'open':c,'high':c,'low':c,'volume':1} for d,c in PX.get(t,[])]} if t in PX else {'error':'x'} for t in json.loads(r.request.post_data)['tickers']}}))
    y=seed(pg); st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    s.update(realEstateAssets=[],loans=[],dcaSchedules=[],valuables=[dict(id='ob',name='Montre',category='Collection',purchasePrice=5000,quantity=1,estimates=[dict(date='2026-12-10',value=5000)])],employeePlans=[],dividends=[],incomeSources=[{'id':'i','name':'Salaire','amount':1500}])
    s['brokerEnvelopes']=[{'id':'pea1','name':'PEA','kind':'PEA','cash':2740}]
    s['holdings']=[dict(id=i,name=n,ticker=t,type='Action',sectors=[],regions=[],qty=0,pru=0,price=PX[t][-1][1],dividend=0,envelopeId='pea1') for i,n,t,_,_ in LINES]
    o=lambda i,t,n,side,q,px,d,**k: dict(id=i,envelopeId='pea1',ticker=t,name=n,side=side,qty=q,price=px,fees=0,ttf=0,date=d,**k)
    s['brokerOrders']=[o('o'+i,t,n,'buy',q or 30,px,'2026-12-10',initial=True) for i,n,t,q,px in LINES]+[o('v','ALP','Alpha Énergie','sell',30,62,'2026-12-18'),o('d','DEPOT','Apport','buy',1,1800,'2026-12-04')]
    s['savingsAccounts']=[dict(id='la',name='Livret A',rate=1.5,ceiling=22950,balance=14000,isPreset=True,presetKey='livretA')]
    s['savingsDeposits']=[dict(id='r',accountId='la',amount=-600,date='2026-12-20'),dict(id='w',accountId='la',amount=900,date='2026-12-06')]
    nw=[];pf=[]
    for d in range(5,32):
        day=f'2026-12-{d:02d}'; full=d>=10
        inv=1800 if not full else 12200 if d<18 else 12100 if d<25 else 11950
        cost=1800 if not full else 11980 if d<18 else 12040
        sv=(14600 if d<20 else 14000) if full else 300; va=5000 if full else 0
        nw.append(dict(date=day,savings=sv,investments=inv,employeeSavings=0,realEstate=0,valuables=va,total=sv+inv+va)); pf.append(dict(date=day,value=inv,cost=cost))
    pg.goto('http://localhost:5173/icons/icon-16.png')
    pg.evaluate("([a,b,c])=>{localStorage.setItem('fin-tracker-v2',a);localStorage.setItem('networth-snapshots-v1',b);localStorage.setItem('portfolio-snapshots-v1',c)}",[json.dumps(st),json.dumps(nw),json.dumps(pf)])
    pg.goto('http://localhost:5173/'); pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Bilan")')).click()
    card=pg.get_by_role('region',name='Performance des investissements'); card.get_by_text('Alpha Énergie').wait_for()
    month=norm(pg.inner_text('main')); c=norm(card.inner_text())
    if C: pg.wait_for_timeout(900); pg.screenshot(path=f'{C}/mois.png')
    res['les saisies des premiers jours ne sont pas dans l’écart']='Saisies et corrections' not in month and 'Objets de valeur +' not in month and '−850 € sur le mois' in month
    res['dit d’où part le bilan']='Tu as rempli l’appli jusqu’au 10 décembre' in month
    res['retraits']='Retraits de tes comptes −600 €' in month
    res['performance sur l’argent placé']='Gagné −250 €' in c and 'Performance −2,0 %' in c
    res['ligne vendue : date et gain sur le prix d’achat']='Vendue le 18 déc. : +60 € depuis l’achat' in c and 'Plus-values réalisées +60 €' in c
    res['mis de côté : dit depuis quand']='2 100 € net versé depuis le 1er décembre' in month
    res['mis de côté plus haut que les revenus : dit']='140,0 % plus que tes revenus' in month and 'dont crédit remboursé' not in month
    pg.get_by_role('tab',name='Année',exact=True).click(); pg.get_by_role('region',name='Ton épargne').wait_for(); year=norm(pg.inner_text('main'))
    if C: pg.wait_for_timeout(900); pg.screenshot(path=f'{C}/annee.png')
    res['année : même point de départ']='−850 € sur l’année' in year and 'Saisies et corrections' not in year
    res['rien ne dépasse']=pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    res['aucune erreur']=not errs
    b.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
if errs: print(errs)
