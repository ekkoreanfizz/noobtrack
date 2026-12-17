# 1.8.1 : « À regarder aujourd'hui », « En un coup d'œil », Simple / Complet. Données fictives.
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
    if sym.startswith('VIE'):
        t=50*math.exp(0.0006*i); ph=(i%300)/300
        return t*(1.25+0.1*math.sin(ph*12) if ph<0.8 else 1.25-math.sin((ph-0.8)/0.2*math.pi)*0.1)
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
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg)
        pg.evaluate("""() => { localStorage.setItem('noobtrack-fiche-afficher', JSON.stringify(['m20','m50','zones','tendance','canal','figures','consolidation','signaux','croisement'])); localStorage.removeItem('noobtrack-fiche-afficher-181'); localStorage.setItem('noobtrack-fiche-periode','252'); }""")
        pg.reload(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Analyse des titres').first.click(); pg.wait_for_timeout(3500)
        td=pg.get_by_role('region',name='À regarder aujourd’hui'); t=norm(td.inner_text())
        res['liste du jour : Saint-Gobain']='Saint-Gobain' in t and 'RSI 10 j' in t
        res['liste du jour : tri, baisse et hausse avant « à surveiller »']=t.find('Saint-Gobain')>t.find('BESI')
        td.screenshot(path=f'{OUT}/v17_today.png')
        td.get_by_role('button').filter(has_text='Saint-Gobain').click(); pg.wait_for_timeout(2500)
        dlg=pg.get_by_role('dialog'); g=dlg.get_by_role('group',name='En un coup d’œil'); gt=norm(g.inner_text())
        res['clic : fiche ouverte']=dlg.count()==1
        res['coup d’œil : 3 pastilles']=all(x in gt for x in ['Graphique','Entreprise','Dividende'])
        res['Afficher : Simple par défaut (une fois)']=dlg.get_by_role('button',name='Afficher · Simple').count()==1
        d=norm(dlg.inner_text())
        res['Simple : pas de figures classiques']='Épaule-tête-épaule' not in d
        dlg.get_by_role('button',name='Afficher').click(); pg.wait_for_timeout(200)
        pg.get_by_role('menu',name='Afficher sur le graphique').get_by_role('button',name='Complet').click(); pg.wait_for_timeout(500)
        res['Complet : tout affiché']='Épaule-tête-épaule' in norm(dlg.inner_text()) and dlg.get_by_role('button',name='Afficher · Complet').count()==1
        dlg.get_by_role('button',name='Afficher').click(); pg.wait_for_timeout(200)
        dlg.screenshot(path=f'{OUT}/v17_fiche.png')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        pg.get_by_role('region',name='Tes titres').locator('tr').filter(has_text='Veolia').first.click(); pg.wait_for_timeout(2500)
        dlg=pg.get_by_role('dialog'); dlg.get_by_role('button',name='10 ans',exact=True).click(); pg.wait_for_timeout(800); d=norm(dlg.inner_text())
        res['support historique sur une moyenne']='Rebondit sur sa MM200 jours' in d and 'Support historique' in d
        dlg.screenshot(path=f'{OUT}/v18_mm.png')
        g=dlg.get_by_role('group',name='En un coup d’œil')
        g.get_by_role('button').filter(has_text='Entreprise').click(); pg.wait_for_timeout(800)
        res['pastille : ouvre son onglet']=dlg.get_by_role('tab',name='Entreprise').get_attribute('aria-selected')=='true'
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
