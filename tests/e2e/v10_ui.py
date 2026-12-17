# 1.6.0 : onglet Actualité du marché, vue d'ensemble allégée, gain du jour, fiche d'une ligne, concurrents suggérés,
# épargne reliée toute seule, fiscalité, bilan du premier jour. Données fictives.
import json, os, datetime, math, re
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
    ix=[('cac','CAC 40',-0.4,7300),('stoxx','Stoxx 600',-0.3,560),('sp','S&P 500',-0.9,6500),('nasdaq','Nasdaq',-1.4,21000),('gold','Or',0.8,2700),('eurusd','Euro / dollar',0.2,1.052),('vix','Indice de peur (VIX)',5,22)]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'indices':[{'id':a,'label':b,'changePercent':c,'price':d,'marketTime':now} for a,b,c,d in ix]}))
# Secteurs : la santé monte le dernier jour, la Tech baisse.
LAST={'EXV4.DE':1.02,'EXV3.DE':0.98,'XLV':1.015,'XLK':0.985}
def historique(route):
    b=json.loads(route.request.post_data or '{}'); out={}
    for t in b.get('tickers',[]):
        pts=[]
        for k in range(1700 if t=='SGO.PA' else 120,-1,-1):
            d=today-datetime.timedelta(days=k)
            if d.weekday()>=5: continue
            pts.append({'date':d.isoformat(),'close':100.0,'high':100,'low':100,'volume':None})
        pts[-1]['close']=100*LAST.get(t,1.0)
        out[t]={'currency':'EUR','points':pts}
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':out}))
DESC='00:00 INTRO\n08:22 SAISONNALITÉ\n13:46 PUBLICATIONS\n27:32 RÉCAP ÉCO\n38:44 MACRO\n51:52 CAC/SMALL/MID\n54:04 ASML/SAF/TTE/AF\n1:01:44 SAN/SGO/ENGI/MC\n1:13:57 BESI/STM'
YT=[{'title':'BOURSE : la semaine en exemple','link':'https://www.youtube.com/watch?v=bbbbbbbbbbb','date':(today-datetime.timedelta(days=1)).isoformat()+'T10:00:00Z','text':DESC,'image':None,'videoId':'bbbbbbbbbbb'}]
SUB=[{'title':'Point Hebdo #41','link':'https://exemple.substack.com/p/point-hebdo-41','date':(today-datetime.timedelta(days=1)).isoformat()+'T08:00:00Z','text':'Texte d’exemple.','image':None}]
def flux(route):
    u=json.loads(route.request.post_data or '{}').get('url','')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'items':YT} if 'youtube' in u else {'items':SUB}))
peers_reqs=[]
def concurrents(route):
    peers_reqs.append(json.loads(route.request.post_data or '{}').get('symbol'))
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'peers':[{'ticker':'CS.PA','name':'Compagnie Exemple','same':'industry'}]}))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',quotes); pg.route('**/api/marche',marche); pg.route('**/api/historique',historique); pg.route('**/api/flux',flux)
    pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}'))
    pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body='{"results":{}}'))
    pg.route('**/api/concurrents',concurrents); pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg); pg.wait_for_timeout(2500)
        main=lambda: norm(pg.inner_text('main'))
        t=main()
        # Vue d'ensemble allégée
        res['accueil : plus de « Nouvel ordre »']=pg.get_by_role('button',name='+ Nouvel ordre').count()==0
        res['accueil : petit lien actualiser']=pg.get_by_role('button',name='actualiser',exact=True).count()==1 and pg.get_by_role('button',name='Actualiser les cours').count()==0
        res['accueil : plus de « depuis le … » avec l’argent versé']=not re.search(r'depuis le \d+ \w+\s*$',t.split('\n')[3] if len(t.split('\n'))>3 else '')
        ms=pg.get_by_role('region',name='Le marché aujourd’hui'); mt=norm(ms.inner_text()) if ms.count() else ''
        res['accueil : carte Le marché aujourd’hui']='CAC 40 −0,4 %' in mt and 'S&P 500 −0,9 %' in mt and 'tes placements' in mt
        res['accueil : l’argent va vers la santé']='l’argent va vers la santé' in mt
        res['accueil : nouvelle vidéo']='nouvelle vidéo' in mt
        res['accueil : récap, secteurs et lectures partis']=pg.get_by_role('region',name='Récap du jour').count()==0 and pg.get_by_role('region',name='Mes lectures').count()==0
        res['accueil : Évolution juste sous le marché']=0<t.find('Le marché aujourd’hui')<t.find('Évolution du patrimoine')<t.find('À faire')
        kpi=norm(pg.locator('main button').filter(has_text='sur les titres').first.inner_text())
        res['accueil : gain du jour sur Investissements']='Aujourd’hui' in kpi
        ms.screenshot(path=f'{OUT}/v10_marche_accueil.png'); pg.screenshot(path=f'{OUT}/v10_accueil.png')
        # Onglet Actualité du marché
        ms.get_by_role('button',name='Voir l’actualité du marché').click(); pg.wait_for_timeout(2000)
        t=main()
        res['marché : onglet ouvert']='Actualité du marché' in t and pg.get_by_role('region',name='La séance').count()==1
        se=norm(pg.get_by_role('region',name='La séance').inner_text())
        res['marché : indices et tes lignes']='CAC 40' in se and 'Tes lignes aujourd’hui' in se
        more=pg.get_by_role('region',name='La séance').get_by_role('button',name=re.compile(r'^\+ \d+ autres? lignes?'))
        res['marché : + autres lignes']=more.count()==1
        if more.count(): more.click(); pg.wait_for_timeout(300); res['marché : autres lignes dépliées']='Masquer les autres lignes' in norm(pg.get_by_role('region',name='La séance').inner_text())
        ro=pg.get_by_role('region',name='Où va l’argent en ce moment')
        ro.get_by_role('button',name='Aujourd’hui').click(); pg.wait_for_timeout(1200); rt=norm(ro.inner_text())
        res['marché : Europe et États-Unis côte à côte']='Europe · STOXX Europe 600' in rt and 'États-Unis · S&P 500' in rt and ro.get_by_role('button',name='États-Unis').count()==0
        res['marché : phrase du jour']=('Aujourd’hui en Europe' in rt or 'Lors de la séance de' in rt) and 'la santé' in rt
        res['marché : lectures le jour, pas de vidéo']=pg.get_by_role('region',name='La vidéo du vendredi').count()==0  # 1.7.1 : vidéos dans l’onglet Semaine
        pg.get_by_role('tab',name='Cette semaine').click(); pg.wait_for_timeout(1500)
        res['marché : vidéo et lectures']=pg.get_by_role('region',name='La vidéo du vendredi').count()==1 and pg.get_by_role('region',name='Mes lectures').count()==1
        le=pg.get_by_role('region',name='Mes lectures')
        res['lectures : nouveau avant']='nouveau' in norm(le.inner_text())
        with pg.context.expect_page() as newp: le.get_by_role('link',name='Point Hebdo #41').click()
        newp.value.close(); pg.wait_for_timeout(300)
        res['lectures : « nouveau » parti une fois lu']='nouveau' not in norm(le.inner_text())
        pg.set_viewport_size({'width':1440,'height':2600}); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/v10_onglet_marche.png'); pg.set_viewport_size({'width':1440,'height':1000})
        # Investissements : gain du jour, clic sur une ligne
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(1500); t=main()
        res['investissements : Aujourd’hui en tête']=bool(re.search(r'Aujourd’hui : [+−][\d ]+ € \([+−][\d,]+ %\)',t))
        pg.get_by_role('tab',name=re.compile('^Tous les comptes')).click(); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/v10_investissements.png')
        res['investissements : colonne Aujourd’hui par compte']='Aujourd’hui' in norm(pg.locator('main table').first.inner_text())
        pg.get_by_role('tab',name=re.compile('^PEA')).click(); pg.wait_for_timeout(800)
        pg.get_by_text('Saint-Gobain',exact=True).first.click(); pg.wait_for_timeout(1500)
        dlg=pg.get_by_role('dialog'); dt=norm(dlg.inner_text()) if dlg.count() else ''
        res['ligne : fiche Cours et risque']='Saint-Gobain' in dt and pg.get_by_role('tab',name='Cours et risque').get_attribute('aria-selected')=='true'
        res['ligne : concurrent suggéré']='Compagnie Exemple' in dt and 'suggéré' in dt and set(peers_reqs)=={'SGO.PA'}
        if not res['ligne : concurrent suggéré']: print('DEBUG', peers_reqs, dt[-600:])
        dlg.get_by_role('button',name='5 ans').click(); pg.wait_for_timeout(300)
        dlg.get_by_role('button',name='Afficher').click(); pg.get_by_role('menu',name='Afficher sur le graphique').locator('label').filter(has_text='Moyenne 200 semaines').click(); pg.wait_for_timeout(500)  # 1.7.1 : menu Afficher
        dt=norm(dlg.inner_text())
        res['fiche : 5 ans + MM200 semaines']='Cours sur 5 ans' in dt and 'moy. 200 semaines' in dt and ('au-dessus de sa MM200 semaines' in dt or 'en dessous de sa MM200 semaines' in dt)
        res['fiche : courbe MM200 tracée']=dlg.locator('path.recharts-curve[stroke="rgb(var(--accent-violet))"]').count()==1
        dlg.screenshot(path=f'{OUT}/v10_fiche_mm200.png')
        pg.get_by_role('menu',name='Afficher sur le graphique').locator('label').filter(has_text='Moyenne 200 semaines').click(); dlg.get_by_role('button',name='Afficher').click(); dlg.get_by_role('button',name='6 mois').click(); pg.wait_for_timeout(300)
        dlg.screenshot(path=f'{OUT}/v10_fiche_ligne.png')
        dlg.get_by_role('button',name='Acheter',exact=True).click(); pg.wait_for_timeout(800)
        res['ligne : Acheter ouvre l’ordre']=pg.locator('[aria-label="Nouvel ordre"]').count()>=1 and pg.get_by_role('dialog').count()<=1
        for _ in range(3):
            if pg.locator('button[aria-label="Fermer"]').count(): pg.locator('button[aria-label="Fermer"]').last.click(force=True); pg.wait_for_timeout(300)
        st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][str(st['currentYear'])]
        h=[x for x in s['holdings'] if x['ticker']=='SGO.PA'][0]
        res['concurrents : suggérés une seule fois']=h.get('peersAuto') is True and h['peers'][0].get('suggested') is True
        # Budget : épargne reliée au compte du même nom
        pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(1200)
        st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][str(st['currentYear'])]
        tg={x['name']:x.get('target','') for x in s['budgetSavings']}
        res['budget : PEA relié au PEA']=tg.get('PEA','').startswith('broker:')
        res['budget : Livret A relié au livret']=tg.get('Livret A','').startswith('savings:')
        res['budget : dépenses au centime']='909,87 € fixes' in main()
        pg.set_viewport_size({'width':1100,'height':1000}); pg.wait_for_timeout(300)
        pg.get_by_role('region').filter(has_text='Épargne prévue').first.screenshot(path=f'{OUT}/v10_budget_1100.png') if pg.get_by_role('region').filter(has_text='Épargne prévue').count() else pg.screenshot(path=f'{OUT}/v10_budget_1100.png')
        pg.set_viewport_size({'width':1440,'height':1000})
        # Fiscalité
        pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(1000); t=main()
        res['fiscalité : pas de « tranche 0 % » sans revenu']='indique ton revenu en haut pour la connaître' in t
        pg.get_by_role('button',name=re.compile('^Utiliser les')).click(); pg.wait_for_timeout(500)
        res['fiscalité : revenu du budget utilisé']=pg.get_by_label('Revenu net imposable de l’année').input_value()=='36000'
        # Bilan du premier jour
        pg.get_by_role('button',name='Bilan').first.click(); pg.wait_for_timeout(1000); t=main()
        res['bilan : premier jour expliqué']='Pas encore assez d’historique' in t and '−588' not in t
        # Réglages : plus de phrase hors sujet
        pg.get_by_role('button',name='Réglages').first.click(); pg.wait_for_timeout(600)
        res['réglages : plus de phrase sur l’objectif']='Ton objectif se règle' not in main()
        # Mobile : « + » puis « Un achat ou une vente » ouvre le formulaire du premier coup
        pg.set_viewport_size({'width':390,'height':844}); pg.goto('http://localhost:5173/'); pg.wait_for_timeout(1500)
        pg.locator('nav button[aria-label="Ajouter"]').click(); pg.wait_for_timeout(300)
        pg.get_by_text('Un achat ou une vente').click(); pg.wait_for_timeout(2000)
        res['mobile : nouvel ordre du premier coup']=pg.locator('[aria-label="Nouvel ordre"]').count()>=1 and pg.get_by_role('button',name='Enregistrer l’achat').count()>=1
    except Exception as e:
        res['test arrivé au bout']=False; print('ARRÊT :', str(e).split('\n')[0][:200]); pg.screenshot(path=f'{OUT}/v10_arret.png')
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs); br.close()
