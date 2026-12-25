import json,sys,os,re; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return ' '.join(t.replace('\u202f',' ').replace('\xa0',' ').split())
Y=2026
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def page(now):
        pg=b.new_page(viewport={'width':1440,'height':900},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.clock.set_fixed_time(now)
        def hist(route):
            t=json.loads(route.request.post_data)['tickers']
            route.fulfill(json={'results':{s:{'points':[{'date':d,'close':c,'open':c,'high':c,'low':c,'volume':1} for d,c in (('2026-01-02',50),('2026-06-01',50),('2026-12-20',61))]} if s.startswith(('EXA','EXB')) else {'error':'x'} for s in t}})
        # Un cours fixe pour la plus grosse ligne : le patrimoine du jour suit alors l'historique inventé plus bas, sans dépendre du vrai cours.
        pg.route('**/api/stock-quotes',lambda r: r.fulfill(json={'quotes':[{'ticker':t,'price':717.2,'changePercent':0,'marketTime':now+'Z','currency':'EUR','resolvedSymbol':t} for t in json.loads(r.request.post_data).get('tickers',[]) if t=='CW8.PA']}))
        pg.route('**/api/historique',hist); return pg
    def go(pg):
        pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Bilan")')).click(); pg.wait_for_timeout(600)
        pg.get_by_role('tab',name=re.compile('Mon année')).click(); pg.wait_for_timeout(1200); return norm(pg.inner_text('main'))
    pg=page('2026-12-24T10:00:00'); y=seed(pg); st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    s['brokerEnvelopes'][0]['openedOn']='2023-04-12'; s['brokerEnvelopes'].append({'id':'cto','name':'Compte-titres','kind':'CTO','cash':200})
    for i,n,t,q,px in (('x1','Exemple A','EXA',10,55),('x2','Exemple B','EXB',30,50)):
        s['holdings'].append(dict(id=i,name=n,ticker=t,type='Action',sectors=[],regions=[],qty=0,pru=0,price=61,dividend=0,envelopeId='cto')); s['brokerOrders'].append(dict(id='b'+i,envelopeId='cto',ticker=t,name=n,side='buy',qty=q,price=px,fees=0,ttf=0,date='2026-03-02'))
    s['brokerOrders']+=[dict(id='s1',envelopeId='cto',ticker='EXB',name='Exemple B',side='sell',qty=15,price=60,fees=0,ttf=0,date='2026-09-02'),dict(id='dp',envelopeId='pea1',ticker='DEPOT',name='Apport',side='buy',qty=1,price=300,fees=0,ttf=0,date='2026-11-05')]
    s['employeePlans']=[{'id':'pee','name':'PEE','kind':'PEE','balance':3600}]
    snaps=[{'date':f'2026-{m:02d}-{d:02d}','savings':10400+m*110,'investments':62000+m*830+d*4+(900 if (m,d)>=(11,5) else 0),'employeeSavings':3000+m*50,'realEstate':88230+m*588,'valuables':0} for m in range(1,13) for d in (1,15,28) if (m,d)<=(12,15)]
    snaps.insert(0,{'date':'2025-12-31','savings':10400,'investments':62000,'employeeSavings':3000,'realEstate':88230,'valuables':0})
    for x in snaps: x['total']=sum(x[k] for k in ('savings','investments','employeeSavings','realEstate','valuables'))
    def load(pg,sn):
        pg.goto('http://localhost:5173/'); pg.wait_for_timeout(400)
        pg.evaluate("([a,b])=>{localStorage.setItem('fin-tracker-v2',a);localStorage.setItem('networth-snapshots-v1',b);localStorage.removeItem('portfolio-snapshots-v1')}",[json.dumps(st),json.dumps(sn)]); pg.reload(); pg.wait_for_timeout(1200)
    load(pg,snaps); t=go(pg)
    for k in ('Mon année 2026','Ton patrimoine aujourd’hui','depuis le 1er janvier','Mis de côté','Gagné en bourse','Meilleure ligne : Exemple B · depuis le 2 mars','Moins bonne ligne : Exemple A','+10,9 %','Ventes de l’année +150 €','Dividendes reçus 0 €','Crédit remboursé','Ton plus gros mois : novembre','Épargne salariale','Pour 2027','Au même rythme, mis de côté en 2027 environ','Ton PEA aura 5 ans le 12 avril 2028 18,6 % sur les gains au lieu de 31,4 %','Impôt sur tes ventes de 2026'): res[k]=k in t
    res['pas de message d’historique court']='suit ton patrimoine depuis' not in t
    pg.screenshot(path=f'{OUT}/mon_annee.png')
    pg.pdf(path=f'{OUT}/mon_annee.pdf',format='A4'); res['PDF : une page']=open(f'{OUT}/mon_annee.pdf','rb').read().count(b'/Type /Page\n')==1
    pg.set_viewport_size({'width':820,'height':900}); pg.wait_for_timeout(300); res['étroit : rien ne dépasse']=pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'); pg.set_viewport_size({'width':1440,'height':900})
    pg.get_by_role('tab',name='Mois').click(); pg.wait_for_timeout(300); res['retour au Bilan']='D’où vient' in norm(pg.inner_text('main'))
    # Historique court : l'appli suit depuis décembre
    load(pg,[x for x in snaps if x['date']>='2026-12-01']); t=go(pg)
    res['court : dit depuis quand']='L’appli suit ton patrimoine depuis le 1er décembre' in t.replace('\xa0',' ') and '2027 sera ta première année complète' in t
    res['court : ni rythme ni plus gros mois']='Au même rythme' not in t and 'plus gros mois' not in t
    pg.screenshot(path=f'{OUT}/mon_annee_court.png')
    # Janvier suivant : l'année passée d'abord
    p2=page('2027-01-05T10:00:00'); load(p2,snaps+[{**snaps[-1],'date':'2026-12-31'}]); t=go(p2)
    res['janvier : année passée']='Mon année 2026' in t and 'au 31 décembre' in t and 'en un an' in t
    p2.get_by_label('Année',exact=True).select_option('2027'); p2.wait_for_timeout(500); res['janvier : année en cours']='Mon année 2027' in norm(p2.inner_text('main'))
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
