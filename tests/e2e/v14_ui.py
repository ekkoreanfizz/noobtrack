# 1.7.0 : menu Investir, figures chartistes, RSI 10 jours, périodes 10 ans / Tout, pastille « à surveiller », lignes repliables. Données fictives.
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
        # 9 ans de hausse régulière (+8 %/an), puis double sommet vers 100 et repli à 94
        if i<N-160: return 50*math.exp(math.log(1.05)*(i/252)*1.0)*(1+0.015*math.sin(i/11))
        base=50*math.exp(math.log(1.05)*((N-160)/252))
        k=i-(N-160); return lin([(0,base),(50,100),(85,88),(120,100.4),(160,94)],k)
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
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':(94 if t.startswith('SGO') else 100),'changePercent':0.4,'marketTime':datetime.datetime.now(datetime.timezone.utc).isoformat(),'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/historique',hist); pg.route('**/api/stock-quotes',quotes)
    pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[]} for t in json.loads(r.request.post_data or '{}').get('tickers',[])}})))
    CH=[{'title':'Une vidéo courte','link':'https://www.youtube.com/watch?v=aaa','date':today.isoformat()+'T10:00:00Z','text':'rien','image':None,'videoId':'aaa'},
        {'title':'Point de marché avec Nicolas Chéron | exemple','link':'https://www.youtube.com/watch?v=bbb','date':today.isoformat()+'T18:00:00Z','text':'SOMMAIRE\n00:00 Introduction\n6:05 Le Top / Flop\n20:00 Indices boursiers, métaux, Bitcoin\n30:50 Actions françaises et étrangères','image':None,'videoId':'bbb'}]
    pg.route('**/api/flux',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'items':CH if 'UCq0ziDwwrbypsReqS44bfJw' in (r.request.post_data or '') else []})))
    for u in ['marche','actus','benchmark-history','concurrents']: pg.route(f'**/api/{u}**',lambda r: r.fulfill(status=200,content_type='application/json',body='{}'))
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg)
        pg.evaluate("""() => { localStorage.setItem('noobtrack-fiche-afficher', JSON.stringify(['m20','m50','zones','tendance','canal','figures','consolidation','signaux','croisement'])); localStorage.setItem('noobtrack-fiche-afficher-181','1'); }"""); pg.reload(); pg.wait_for_timeout(1200)
        side=norm(pg.locator('aside').first.inner_text())
        sl=side.lower(); res['menu : partie Investir']=sl.find('objets de valeur')<sl.find('investir')<sl.find('analyse des titres')<sl.find('actualité du marché')<sl.find('suivi')<sl.find('budget')
        # Pastille sur Saint-Gobain (près de la résistance ou du support) dans « Tes titres »
        pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(3000)
        tt=pg.get_by_role('region',name='Tes titres')
        row=tt.locator('tr').filter(has_text='Saint-Gobain').first
        res['pastille « à surveiller »']='à surveiller' in norm(row.inner_text())
        row.click(); pg.wait_for_timeout(2500)
        dlg=pg.get_by_role('dialog'); d=norm(dlg.inner_text())
        res['fiche : RSI 10 jours']='RSI 10 jours' in d and 'Humeur des acheteurs' in d
        res['fiche : écart au record']='Par rapport à son record' in d
        res['fiche : bouton Afficher']=dlg.get_by_role('button',name='Afficher').count()==1
        res['fiche : tendances CT MT LT']=all(x in d for x in ['Court terme · 20 jours','Moyen terme · 50 jours','Long terme · 200 jours'])
        dlg.get_by_role('button',name='1 an',exact=True).click(); pg.wait_for_timeout(600); d=norm(dlg.inner_text())
        res['1 an : double sommet en formation']='Double sommet en formation' in d
        res['1 an : explication et règle']='Ce que montrent ces figures' in d and 'Deux sommets à moins de 3' in d
        res['1 an : zone (bande)']='Zone de résistance' in d or 'Zone de support' in d
        dlg.screenshot(path=f'{OUT}/v14_fiche_1an.png')
        dlg.get_by_role('button',name='10 ans',exact=True).click(); pg.wait_for_timeout(600); d=norm(dlg.inner_text())
        res['10 ans : période affichée']='Cours sur 10 ans' in d
        res['10 ans : canal haussier']='Canal haussier' in d
        res['10 ans : support montant']='Support montant' in d
        chip=dlg.get_by_role('group',name='Figures repérées').get_by_role('button').first
        chip.click(); pg.wait_for_timeout(200)
        res['pastille de figure : masquer']=chip.get_attribute('aria-pressed')=='false'
        dlg.screenshot(path=f'{OUT}/v14_fiche_10ans.png')
        dlg.get_by_role('button',name='Tout',exact=True).click(); pg.wait_for_timeout(1500); d=norm(dlg.inner_text())
        res['Tout : depuis 2000']='Cours depuis 2000' in d
        dlg.get_by_role('button',name='Afficher').click(); pg.wait_for_timeout(200)
        menu=pg.get_by_role('menu',name='Afficher sur le graphique')
        for lab in ['Zones de support et de résistance','Lignes de tendance','Canal de tendance','Figures classiques','Consolidation et compression','Divergence RSI, pull-back, gaps','Croisement des moyennes 50 / 200 jours']: menu.locator('label').filter(has_text=lab).click()
        menu.locator('label').filter(has_text='Volume').click(); pg.wait_for_timeout(300); d=norm(dlg.inner_text())
        res['Afficher : figures coupées']='Ce que montrent ces figures' not in d and 'Figures repérées' not in d
        res['Afficher : volume']='barres grises = volume' in d
        menu.get_by_role('button',name='Complet').click(); pg.wait_for_timeout(200)
        dlg.get_by_role('button',name='Afficher').click()
        dlg.get_by_role('button',name='6 mois',exact=True).click(); pg.wait_for_timeout(300)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # Point de marché du mardi (Nicolas Chéron) dans Actualité du marché
        pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(1500)
        res['marché : pas de vidéo le jour']=pg.get_by_role('region',name='Le point de marché du mardi').count()==0
        pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(2500)
        m=pg.get_by_role('region',name='Le point de marché du mardi'); mt=norm(m.inner_text()) if m.count() else ''
        res['mardi : carte et vidéo']='Point de marché avec Nicolas Chéron' in mt and 'un mardi sur deux' in mt
        res['mardi : sommaire']='Actions françaises et étrangères' in mt and '30:50' in mt
        if m.count(): m.screenshot(path=f'{OUT}/v14_mardi.png')
        # Lignes repliables dans Investissements
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(1500)
        pg.get_by_role('tab').nth(1).click(); pg.wait_for_timeout(500)
        b=pg.get_by_role('button',name='Masquer les lignes'); b.click(); pg.wait_for_timeout(300)
        t=norm(pg.inner_text('main'))
        res['lignes repliées : résumé']='voir le détail' in t and 'Masquer les lignes' not in t
        pg.reload(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(1200); pg.get_by_role('tab').nth(1).click(); pg.wait_for_timeout(400)
        res['lignes repliées : gardé']='Voir les lignes' in norm(pg.inner_text('main'))
        pg.get_by_role('button',name='voir le détail').click(); pg.wait_for_timeout(300)
        res['lignes : réouvertes']=pg.locator('main table').count()>=1
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
