import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]; seen={'native':[]}; FX={'usd':1.0865}
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
SEARCH={'results':[{'symbol':'AAPL','name':'Apple Inc.','exchange':'NASDAQ','type':'Action'}]}
def quotes(route):
    body=json.loads(route.request.post_data or '{}'); out=[]
    for t in body.get('tickers') or []:
        out.append({'ticker':t,'price':36.37,'currency':'EUR','nativePrice':36.37,'nativeCurrency':'EUR','name':None})
    for t in body.get('nativeTickers') or []:
        seen['native'].append(t); price=201.10 if len(seen['native'])<=2 else 205.0
        out.append({'ticker':t,'price':185.0,'currency':'EUR','nativePrice':price,'nativeCurrency':'USD','name':'Apple Inc.'})
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':out}))
def state(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/search', lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps(SEARCH)))
    pg.route('**/api/stock-quotes', quotes)
    pg.route('**/api/fx', lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'date':'2026-12-07' if FX['usd']==1.0865 else '2026-12-08','rates':{'USD':FX['usd']}})))
    y=seed(pg)
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(800)
    pg.get_by_role('button',name='+ Ajouter un compte').first.click(); pg.wait_for_timeout(300)
    res['PEA : pas de choix de devise']=pg.get_by_label('Devise du compte').count()==0 and 'Un PEA est toujours en euros' in norm(pg.inner_text('main'))
    pg.get_by_label('Nom').fill('CTO US'); pg.get_by_label('Type').select_option('CTO')
    pg.get_by_label('Devise du compte').select_option('USD'); pg.wait_for_timeout(500)
    res['formulaire : liquidités en $']=pg.get_by_label('Liquidités au départ ($)').count()==1
    pg.get_by_label('Liquidités au départ ($)').fill('1700')
    pg.screenshot(path=f'{OUT}/nouveau_compte.png')
    pg.get_by_role('button',name='Créer le compte').click(); pg.wait_for_timeout(500)
    s=state(pg,y); e=next(x for x in s['brokerEnvelopes'] if x['name']=='CTO US')
    res['compte en dollars créé']=e.get('currency')=='USD' and e['cash']==1700 and e.get('fxRate')==1.0865
    if pg.get_by_role('button',name='‹ Tous les comptes').count()==0:
        pg.locator('button[title="Ouvrir CTO US et ses lignes"]').click(); pg.wait_for_timeout(500)  # refonte : vue d’un compte
    t=norm(pg.inner_text('main'))
    res['bandeau : liquidités 1 700 $, total ≈ 1 565 €']='1 700 $' in t and '1 565 €' in t  # refonte : montants arrondis dans le bandeau
    pg.get_by_role('button',name='+ Nouvel ordre').click(); pg.wait_for_timeout(400)
    res['pas de choix € / $ par ligne']=pg.get_by_role('radio',name='$ Dollar').count()==0
    pg.get_by_role('combobox',name='Rechercher un titre').fill('apple'); pg.wait_for_timeout(800)
    pg.get_by_role('option',name='Apple Inc.').first.click(); pg.wait_for_timeout(1400)
    res['cours en $ prérempli']=pg.get_by_label('Cours d’exécution ($)').input_value()=='201,1'
    pg.get_by_label('Quantité',exact=False).first.fill('3'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('body'))
    fee_eur=None
    res['montant 603,30 $ et ≈ €']='603,30 $' in t and 'Soit en euros, à 1 € = 1,0865 $' in t
    pg.screenshot(path=f'{OUT}/drawer_usd.png')
    pg.get_by_role('button',name='Enregistrer l’achat').click(); pg.wait_for_timeout(900)
    s=state(pg,y); e=next(x for x in s['brokerEnvelopes'] if x['name']=='CTO US'); o=next(o for o in s['brokerOrders'] if o['ticker']=='AAPL')
    fee_usd=(o['fees']+o['ttf'])*1.0865
    res['ordre : prix € + $ + taux']=o.get('currency')=='USD' and o['priceCcy']==201.1 and abs(o['price']-201.1/1.0865)<1e-6
    res['liquidités débitées en $']=abs(e['cash']-(1700-603.3-fee_usd))<0.01
    pg.get_by_role('button',name='Historique des opérations').first.click(); pg.wait_for_timeout(500)  # historique ouvert dans la page
    t=norm(pg.get_by_role('region',name='Historique · ').inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    res['historique en $']='201,10 $ (1 € = 1,0865 $)' in t and f"−{fee_usd+603.3:.2f} $".replace('.',',') in t
    # dépôt
    pg.get_by_role('button',name='Déposer').first.click(); pg.wait_for_timeout(300)
    res['dépôt : montant en $']=pg.get_by_label('Montant ($)').count()==1
    pg.locator('input[inputmode=decimal]').last.fill('100'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    s=state(pg,y); e2=next(x for x in s['brokerEnvelopes'] if x['name']=='CTO US')
    res['dépôt +100 $']=abs(e2['cash']-e['cash']-100)<0.01
    # nouveau taux + cours 205 $
    FX['usd']=1.09
    pg.get_by_role('button',name='‹ Tous les comptes').click(); pg.wait_for_timeout(400)  # refonte : « actualiser » est sur la vue de tous les comptes
    pg.get_by_role('button',name='actualiser',exact=True).first.click(); pg.wait_for_timeout(1300)
    pg.locator('button[title="Ouvrir CTO US et ses lignes"]').click(); pg.wait_for_timeout(500)  # refonte : vue d’un compte
    pg.get_by_role('button',name='Secteurs et pays du CTO US').click(); pg.wait_for_timeout(500)  # carte repliée dans un compte
    t=norm(pg.inner_text('main'))
    res['titres 615,00 $ ≈ 564 €']='615,00 $' in t and 'sur 564 € de titres' in t
    res['dont change −1,82 €']='dont change −1,82 €' in t
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':min(h+20,2200)}); pg.wait_for_timeout(400)
    pg.screenshot(path=f'{OUT}/cto_usd.png'); pg.set_viewport_size({'width':1440,'height':900})
    # totaux en euros
    s=state(pg,y); e3=next(x for x in s['brokerEnvelopes'] if x['name']=='CTO US')
    pg.get_by_role('button',name='‹ Tous les comptes').click(); pg.wait_for_timeout(400)
    row=norm(pg.locator('button[title="Ouvrir CTO US et ses lignes"]').last.text_content())
    want=f"{e3['cash']/1.09+615/1.09:,.0f}".replace(',',' ')+' €'  # refonte : la carte du compte montre son total en euros
    res['tous les comptes : total converti en €']=want in row and 'en dollars' in row
    # supprimer le dépôt rend le cash
    pg.locator('button[title="Ouvrir CTO US et ses lignes"]').click(); pg.wait_for_timeout(500)  # refonte : vue d’un compte
    pg.get_by_role('button',name='Historique des opérations').first.click(); pg.wait_for_timeout(500)
    hist=pg.get_by_role('region',name='Historique · ').locator('div.grid',has_text='APPORT').first
    hist.get_by_role('button',name='Plus d’actions sur cette opération').click(); pg.get_by_role('menuitem',name='Supprimer l’opération').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('body'))
    res['suppression immédiate avec Annuler']='Apport supprimé' in t and pg.get_by_role('button',name='Annuler').count()>0
    s=state(pg,y); e4=next(x for x in s['brokerEnvelopes'] if x['name']=='CTO US')
    res['suppression du dépôt : −100 $']=abs(e4['cash']-e['cash'])<0.01
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
