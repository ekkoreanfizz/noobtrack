# 1.8.0 : onglet « Entreprise » de la fiche d'un titre (comptes officiels). Données fictives.
import json,sys,os,datetime,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
today=datetime.date.today()
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
def workdays(n):
    d=today; out=[]
    while len(out)<n:
        if d.weekday()<5: out.append(d)
        d-=datetime.timedelta(days=1)
    return out[::-1]
def lin(K,i):
    for (a,va),(b,vb) in zip(K,K[1:]):
        if a<=i<=b: return va+(vb-va)*(i-a)/(b-a)
    return K[-1][1]
N=2520
def close(sym,i):
    if sym.startswith('SGO'):
        # 9 ans de hausse douce puis, sur la dernière année, une épaule-tête-épaule en formation
        k=i-(N-252)
        if k<0: return 40+20*i/(N-252)
        return lin([(0,60),(90,80),(150,100),(170,90),(190,110),(210,91),(230,100.5),(251,95)],k)
    return 100+3*math.sin(i/7)
def hist(route):
    b=json.loads(route.request.post_data or '{}'); out={}
    for t in b.get('tickers',[]):
        if b.get('range')=='max':
            pts=[{'date':f'{y}-{m:02d}-01','close':20+ (y-2000)*3+m*0.2,'high':0,'low':0,'volume':5000} for y in range(2000,today.year+1) for m in range(1,13) if datetime.date(y,m,1)<=today]
        else:
            pts=[{'date':d.isoformat(),'close':round(close(t,i),4),'high':0,'low':0,'volume':1000+i%50} for i,d in enumerate(workdays(N))]
        out[t]={'currency':'EUR','points':pts}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
def quotes(route):
    b=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':(95 if t.startswith('SGO') else 100),'changePercent':0.4,'marketTime':datetime.datetime.now(datetime.timezone.utc).isoformat(),'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/historique',hist); pg.route('**/api/stock-quotes',quotes)
    pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[]} for t in json.loads(r.request.post_data or '{}').get('tickers',[])}})))
    CH=[{'title':'Une vidéo courte','link':'https://www.youtube.com/watch?v=aaa','date':today.isoformat()+'T10:00:00Z','text':'rien','image':None,'videoId':'aaa'},
        {'title':'Point de marché avec Nicolas Chéron | exemple','link':'https://www.youtube.com/watch?v=bbb','date':today.isoformat()+'T18:00:00Z','text':'SOMMAIRE\n00:00 Introduction\n6:05 Le Top / Flop\n20:00 Indices boursiers, métaux, Bitcoin\n30:50 Actions françaises et étrangères','image':None,'videoId':'bbb'}]
    pg.route('**/api/flux',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'items':CH if 'UCq0ziDwwrbypsReqS44bfJw' in (r.request.post_data or '') else []})))
    for u in ['marche','actus','benchmark-history','concurrents']: pg.route(f'**/api/{u}**',lambda r: r.fulfill(status=200,content_type='application/json',body='{}'))
    def ent(route):
        b=json.loads(route.request.post_data or '{}'); calls.append(b.get('isin'))
        Y=lambda y,k:{'end':f'{y}-12-31','revenue':40e9*k,'opIncome':4e9*k,'netIncome':2.6e9*k,'cfo':4.4e9*k,'eps':5.2*k,'da':1.8e9,'assets':60e9,'equity':25e9,'currentAssets':20e9,'currentLiabilities':17e9*(1.02-0.01*(k>1)),'debtLong':10e9/k,'debtShort':3e9,'cash':5e9}
        years=[Y(2020+i,1.05**i) for i in range(5)]
        route.fulfill(status=200,content_type='application/json',body=json.dumps({'lei':'TESTLEI','name':'EXEMPLE SA','currency':'EUR','years':years,'reports':[{'end':y['end'],'url':'https://filings.xbrl.org/exemple/'+y['end']} for y in years[1:]]}))
    calls=[]
    pg.route('**/api/entreprise',ent)
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg)
        pg.get_by_role('button',name='Analyse des titres').first.click(); pg.wait_for_timeout(3000)
        pg.get_by_role('region',name='Tes titres').locator('tr').filter(has_text='Saint-Gobain').first.click(); pg.wait_for_timeout(2500)
        dlg=pg.get_by_role('dialog')
        dlg.get_by_role('tab',name='Entreprise').click(); pg.wait_for_timeout(2500); d=norm(dlg.inner_text())
        res['ISIN de la ligne envoyé']=calls[:1]==['FR0000125007']
        res['en bref']='En bref :' in d and 'note' in d
        res['tuile PER et moyenne']='Prix de l’action · PER' in d and 'sa moyenne sur' in d
        res['tuile dette']='de bénéfice d’exploitation pour la rembourser' in d
        res['tuile Piotroski']='score de Piotroski' in d and '/ 9' in d
        res['Altman absent expliqué']='bénéfices mis en réserve' in d
        res['points forts']='Ventes en hausse 4 années de suite' in d
        res['graphique ventes et bénéfice']='Ventes et bénéfice sur 5 ans' in d
        res['détail des tests']=dlg.get_by_role('list',name='Tests de solidité').locator('li').count()==9
        res['sources : liens vers les rapports']=dlg.get_by_role('link',name='rapport 2024').count()==1
        dlg.screenshot(path=f'{OUT}/v16_entreprise.png')
        before=len(calls)
        pg.reload(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Analyse des titres').first.click(); pg.wait_for_timeout(2500)
        pg.get_by_role('region',name='Tes titres').locator('tr').filter(has_text='Saint-Gobain').first.click(); pg.wait_for_timeout(2000)
        pg.get_by_role('dialog').get_by_role('tab',name='Entreprise').click(); pg.wait_for_timeout(1500)
        res['gardé 30 jours (pas relu)']=len(calls)==before and 'En bref' in norm(pg.get_by_role('dialog').inner_text())
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
