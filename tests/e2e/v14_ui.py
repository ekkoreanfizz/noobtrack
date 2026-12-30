# 1.7.0 : menu Investir, figures chartistes, RSI 10 jours, périodes 10 ans / Tout, pastille avec sa raison, lignes repliables. Données fictives.
import json,sys,os,datetime,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, page_marche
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
    pg.route('**/api/flux',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'items':CH if 'UULVq0ziDwwrbypsReqS44bfJw' in (r.request.post_data or '') else []})))
    for u in ['marche','actus','benchmark-history','concurrents']: pg.route(f'**/api/{u}**',lambda r: r.fulfill(status=200,content_type='application/json',body='{}'))
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg)
        pg.evaluate("localStorage.setItem('noobtrack-fiche-graphique', JSON.stringify({unit:'j',show:{figures:true}}))"); pg.reload(); pg.wait_for_timeout(1200)
        side=norm(pg.locator('aside').first.inner_text())
        sl=side.lower(); res['menu : partie Investir']=sl.find('objets de valeur')<sl.find('investir')<sl.find('marché')<sl.find('secteurs')<sl.find('mes titres')<sl.find('ressources')<sl.find('suivi')<sl.find('budget')
        # Pastille sur Saint-Gobain (près de la résistance ou du support) dans « Tes titres »
        pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(3000)
        tt=pg.get_by_role('region',name='Tes titres')
        row=tt.locator('div.group',has=pg.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]')).first
        res['pas de pastille sans vraie raison (un niveau proche)']='à surveiller' not in norm(row.inner_text())
        row.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]').click(); pg.wait_for_timeout(2500)
        dlg=pg.get_by_role('dialog'); d=norm(dlg.inner_text())
        res['fiche : RSI 10 jours']=dlg.get_by_label('Nombre de bougies du RSI').input_value()=='10'
        j=dlg.get_by_label('Nombre de bougies du RSI'); j.fill('14'); j.press('Enter'); j.fill('0'); j.press('Enter'); pg.wait_for_timeout(200); res['fiche : RSI réglable et retenu']=pg.evaluate("localStorage.getItem('noobtrack-rsi-jours')")=='14' and j.input_value()=='14'; j.fill('10')
        res['fiche : tendances CT MT LT']=all(x in norm(dlg.get_by_label('Tendances',exact=True).inner_text()) for x in ['1 mois','2 mois et demi','10 mois'])
        # 1.9.8 : nouveau graphique (bougies, figures par un bouton)
        res['1J : double sommet en formation']='Double sommet en formation' in d
        res['1J : son résultat au test']='annonce une baisse : juste 40 fois sur 100, contre 48 au hasard' in d
        dlg.get_by_role('button',name='Double sommet en formation').click(); pg.wait_for_timeout(300); t=norm(dlg.inner_text()); res['1J : explication et règle, au clic']='Comment c’est repéré' in t and 'Refermer' in t; dlg.get_by_role('button',name='Double sommet en formation').click()
        z=' '.join(b.get_attribute('title') or '' for b in dlg.get_by_role('group',name='Repères du graphique').locator('button').all()); res['1J : zones']='Support le plus proche' in z and 'Résistance la plus proche' in z
        dlg.screenshot(path=f'{OUT}/v14_fiche_1j.png')
        dlg.get_by_role('button',name='1M',exact=True).click(); pg.wait_for_timeout(600); d=norm(dlg.inner_text())
        dlg.screenshot(path=f'{OUT}/v14_fiche_1m.png')
        dlg.get_by_role('button',name='Signaux').click(); pg.wait_for_timeout(300)
        res['Figures coupées']='Figures vues, sans valeur prouvée' not in norm(dlg.inner_text())
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        # Point de marché du mardi (Nicolas Chéron) dans Actualité du marché
        page_marche(pg,'Jour'); pg.wait_for_timeout(1500)
        res['marché : pas de vidéo le jour']=pg.get_by_role('region',name='Le point du mardi').count()==0
        page_marche(pg,'Semaine'); pg.wait_for_timeout(2500)
        pg.get_by_role('button',name='Ressources').first.click(); pg.wait_for_timeout(1500)  # 1.9.2 : page Ressources
        pg.get_by_role('button',name='Suivre Nicolas Chéron').click(); pg.get_by_role('region',name='Les dernières sorties').get_by_role('button',name='Point de marché').first.click(); pg.wait_for_timeout(500); m=pg.locator('body'); mt=md=norm(m.inner_text())
        res['mardi : carte et vidéo']='Point de marché avec Nicolas Chéron' in mt
        res['mardi : sommaire']='Actions françaises et étrangères' in md and '30:50' in md
        if m.count(): m.screenshot(path=f'{OUT}/v14_mardi.png')
        # (Lignes repliables : retirées par la refonte d’Investissements, les lignes sont compactes dans la vue de chaque compte.)
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
