# Courbes de l'accueil : jours de saisie pas comptés, vraie période, lignes d'un PER suivies par ISIN. Données fictives, cours figés.
import json, os, datetime
from playwright.sync_api import sync_playwright
from seed import seed, H
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
today=datetime.date.today(); D=lambda n:(today-datetime.timedelta(days=n)).isoformat()
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'); ISIN='LU1681043599'; PX={h[1]:h[5] for h in H}
def quotes(r):
    b=json.loads(r.request.post_data or '{}')
    out=[{'ticker':t,'price':PX.get(t,100.0),'changePercent':0.5,'marketTime':now,'resolvedSymbol':t,'currency':'EUR'} for t in b.get('tickers') or []]
    # Comme le vrai serveur : la réponse à un ISIN porte le symbole trouvé
    out+=[{'ticker':'CW8.PA','isin':i,'price':42.0,'changePercent':0.7,'marketTime':now,'resolvedSymbol':'CW8.PA','currency':'EUR'} for i in b.get('isins') or [] if i==ISIN]
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':out}))
def bench(r):
    ts=json.loads(r.request.post_data or '{}').get('tickers',[]); rows=[]
    for k in range(60,-1,-1):
        d=today-datetime.timedelta(days=k)
        if d.weekday()<5: rows.append({'date':d.isoformat(),**{t:PX.get(t,100.0)*(1+0.004*((k*7+i*3)%5-2)*(k>0)) for i,t in enumerate(ts)}})
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'benchmarks':rows}))
def rep(b): return lambda r: r.fulfill(status=200,content_type='application/json',body=b)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',quotes); pg.route('**/api/benchmark-history',bench)
    for u,b in (('search','{"results":[]}'),('historique','{"results":{}}'),('dividends','{"results":{}}'),('marche','{"indices":[]}'),('flux','{"items":[]}'),('actus','{"news":{}}'),('justetf**','{}')):
        pg.route('**/api/'+u,rep(b))
    y=seed(pg); st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    s['realEstateAssets']=[]; s['brokerOrders']=[{**o,'date':D(13),'price':round(o['price']*0.85,2),'initial':True} for o in s['brokerOrders']]
    lines=[{'name':'ETF MONDE EXEMPLE','isin':ISIN,'units':100,'value':4000},{'name':'FONDS PRIVE EXEMPLE','units':10,'value':1000}]
    s['brokerEnvelopes'].append({'id':'per1','name':'PER exemple','kind':'PER','cash':0,'statements':[{'date':D(20),'contract':'X','paidIn':4000,'value':5000,'lines':lines,'payments':[],'balanced':True,'sumLines':5000}]})
    for i,(n,t,q,pr,px,ty) in enumerate([('ETF MONDE EXEMPLE',ISIN,100,32,40,'ETF'),('FONDS PRIVE EXEMPLE','UC-FONDS',10,80,100,'Fonds')]):
        s['holdings'].append(dict(id=f'hp{i}',name=n,ticker=t,type=ty,sectors=[],regions=[],qty=q,pru=pr,price=px,manualPrice=px,dividend=0,envelopeId='per1'))
        s['brokerOrders'].append(dict(id=f'op{i}',envelopeId='per1',ticker=t,name=n,side='buy',qty=q,price=pr,fees=0,ttf=0,date=D(20),initial=True))
    held=sum(h[3]*h[5] for h in H); value=held+2498.08+5000; cost=sum(o['qty']*o['price'] for o in s['brokerOrders'])+2498.08; sav=11610
    pf=[{'date':D(13),'value':500,'cost':500}]+[{'date':D(k),'value':round(value-10*k,2),'cost':round(cost,2)} for k in (12,11,9,8,6,4,2,1)]
    nw=[{'date':D(13),'total':500,'savings':0,'investments':500,'employeeSavings':0,'realEstate':0,'valuables':0}]
    for r in pf[1:]:
        e=0 if r['date']==D(11) else sav  # un livret retiré puis ressaisi
        nw.append({'date':r['date'],'total':round(r['value']+e,2),'savings':e,'investments':r['value'],'employeeSavings':0,'realEstate':0,'valuables':0})
    pg.evaluate("([a,b,c])=>{localStorage.setItem('fin-tracker-v2',a);localStorage.setItem('networth-snapshots-v1',b);localStorage.setItem('portfolio-snapshots-v1',c)}",[json.dumps(st),json.dumps(nw),json.dumps(pf)])
    pg.reload(); pg.wait_for_timeout(2500)
    j=lambda iso:str(int(iso[8:])); hero=pg.get_by_role('region',name='Patrimoine net'); t=norm(hero.inner_text()); print(t)
    evo=t.split('Évolution')[1].split('\n')[0]
    res['patrimoine : courbe depuis la fin de la saisie']=f'depuis le {j(D(9))} ' in 'depuis'+evo.split('depuis')[1]
    res['patrimoine : même montant écrit une seule fois']='€' not in evo
    pill=int(''.join(c for c in t.split('▲')[1].split('€')[0] if c.isdigit()))
    res['patrimoine : plus-value d’avant la saisie pas comptée']=pill<600
    hero.screenshot(path=f'{OUT}/v24_patrimoine.png')
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2500)
    hero=pg.get_by_role('region',name='Investissements · 2 comptes'); t=norm(hero.inner_text()); print(t)
    res['invest : vraie période, compte non suivi nommé']='Performance depuis le' in t and '(hors PER exemple)' in t and 'sur 1 an' not in t
    res['invest : points de départ expliqués']=hero.locator('[title*="part de tes prix d’achat"]').count()==1
    res['invest : une seule ligne sans cours']='1 ligne sans cours du jour' in t
    hero.screenshot(path=f'{OUT}/v24_invest.png')
    row=norm(pg.locator('button[title="Ouvrir PEA et ses lignes"]').inner_text()); res['tes comptes : gain du jour et depuis l’achat']='(+0,5 %)' in row and 'Depuis l’achat' in row
    res['invest : pas de MSCI World dans la vue d’ensemble des comptes']='MSCI World' not in t
    # Secteurs : un double-clic montre les titres dedans, comme sur la carte des pays.
    sec=pg.get_by_role('region',name='Secteurs',exact=True); sec.locator('li').first.dblclick(); d=sec.get_by_role('dialog'); d.wait_for()
    res['secteurs : double-clic, tes titres et leurs montants']=d.locator('li').count()>=1 and '€' in d.locator('li').first.inner_text()
    pg.keyboard.press('Escape'); d.wait_for(state='detached'); res['secteurs : Échap referme']=d.count()==0
    m=pg.get_by_role('region',name='Pays',exact=True); m.locator('path[data-country="États-Unis"]').dblclick(); res['carte : même bulle']=m.get_by_role('dialog').locator('li').count()>=1
    grp=lambda r:[(b.inner_text(),b.is_enabled()) for b in r.get_by_role('group',name='Période').get_by_role('button').all()]
    res['mêmes durées partout, les trop longues grisées']=grp(hero)==[('1 sem.',True),('1 mois',False),('6 mois',False),('1 an',False),('Tout',True)] and 'à partir du' not in t
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(1500); hero=pg.get_by_role('region',name='Patrimoine net')
    path=lambda: hero.locator('path.recharts-area-curve').get_attribute('d'); full=path()
    hero.get_by_role('button',name='1 sem.').click(); pg.wait_for_timeout(500)
    res['1 semaine change la courbe']=path()!=full and 'sur 7 jours' in norm(hero.inner_text())
    ticks=[b['x']+b['width']/2 for b in (x.bounding_box() for x in hero.locator('.recharts-xAxis-tick-labels text, .recharts-xAxis text').all())]; print('dates :',ticks)
    gaps=[b-a for a,b in zip(ticks,ticks[1:])]; res['dates régulières sous la courbe']=len(ticks)>=3 and max(gaps)-min(gaps)<8  # la dernière date est un peu rentrée pour tenir
    hero.screenshot(path=f'{OUT}/v24_semaine.png')
    br.close()
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs:',errs[:5])
