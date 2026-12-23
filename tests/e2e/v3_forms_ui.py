import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
SEARCH={'results':[{'symbol':'MC.PA','name':'LVMH','exchange':'Paris','type':'Action','sector':'Consumer Cyclical'}]}
def quotes(route):
    body=json.loads(route.request.post_data or '{}'); tick=(body.get('tickers') or [''])
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':600,'currency':'EUR','name':None} for t in tick]}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/search', lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps(SEARCH)))
    pg.route('**/api/stock-quotes', quotes)
    y=seed(pg)
    # ── Livrets
    pg.get_by_role('button',name='Épargne').first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='+ Ajouter un livret').first.click(); pg.wait_for_timeout(300)
    dlg=pg.get_by_role('dialog')
    t=norm(dlg.inner_text())
    res['LEP : taux et plafond non modifiables']='Taux 2,5 % · plafond 10 000 €' in t and dlg.get_by_label('Taux net (%)').count()==0 and dlg.get_by_label('Plafond (€)').count()==0
    pg.screenshot(path=f'{OUT}/livret_lep.png')
    dlg.get_by_label('Type').select_option(label='PEL'); pg.wait_for_timeout(200)
    dlg.get_by_role('button',name='Ajouter le livret').click(); pg.wait_for_timeout(200)
    res['PEL sans date refusé']='date d’ouverture du PEL' in norm(dlg.inner_text())
    dlg.get_by_label('Date d’ouverture du PEL').fill('2024-03-15'); pg.wait_for_timeout(200)
    t=norm(dlg.inner_text())
    res['PEL 2024 : 2,25 %, fin 2039']='Taux 2,25 % brut' in t and '15 mars 2039' in t
    pg.screenshot(path=f'{OUT}/livret_pel.png')
    dlg.get_by_label('Solde actuel (€)').fill('3000'); dlg.get_by_role('button',name='Ajouter le livret').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['PEL affiché 2,25 % brut']='2,25 % brut · ouvert le 15/03/2024' in t
    pg.get_by_role('button',name='+ Ajouter un livret').first.click(); pg.wait_for_timeout(300)
    dlg=pg.get_by_role('dialog'); dlg.get_by_label('Type').select_option(label='Livret Jeune'); pg.wait_for_timeout(200)
    dlg.get_by_label('Taux de ta banque (%)').fill('1,2'); dlg.get_by_role('button',name='Ajouter le livret').click(); pg.wait_for_timeout(200)
    res['Livret Jeune sous Livret A refusé']='sous celui du Livret A (1,7 %)' in norm(dlg.inner_text())
    res['Livret Jeune plafond fixe']='1 600 €' in norm(dlg.inner_text())
    dlg.get_by_role('button',name='Annuler').click()
    # ── Compte AV Linxea
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(600)
    pg.get_by_role('button',name='+ Ajouter un compte').click(); pg.wait_for_timeout(300)
    pg.get_by_label('Nom').fill('AV Linxea'); pg.get_by_label('Type').select_option('Assurance Vie'); pg.wait_for_timeout(200)
    res['pas de courtier pour une AV']=pg.locator('section',has_text='Nouveau compte').get_by_label('Courtier').count()==0
    pg.get_by_label('Contrat').select_option(label='Linxea Spirit 2'); pg.get_by_label('Gestion').select_option(label='Gestion pilotée Yomoni'); pg.wait_for_timeout(200)
    t=norm(pg.inner_text('main'))
    res['frais Spirit 2 Yomoni']='UC 0,5 %/an · fonds € 2 %/an · pilotée +0,7 %/an · ETF/actions 0,06 % par opération' in t
    pg.screenshot(path=f'{OUT}/nouveau_compte_av.png')
    pg.get_by_label('Liquidités au départ',exact=False).fill('10000')
    pg.get_by_role('button',name='Créer le compte').click(); pg.wait_for_timeout(500)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); env=[e for e in st['years'][y]['brokerEnvelopes'] if e['name']=='AV Linxea'][0]
    res['compte AV enregistré avec ses frais']=env.get('contract',{}).get('fees',{}).get('pilotPct')==0.7 and 'brokerId' not in env
    pg.locator('button[title="Ouvrir AV Linxea et ses lignes"]').click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('main'))
    pg.get_by_role('button',name='⋯ Réglages du compte').click(); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['en-tête : contrat et gestion']=pg.get_by_label('Contrat').count()==1 and 'pilotée +0,7 %/an' in t
    # PER Bourso
    pg.get_by_role('button',name='‹ Tous les comptes').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='+ Ajouter un compte').click(); pg.wait_for_timeout(300)
    pg.get_by_label('Nom').fill('PER'); pg.get_by_label('Type').select_option('PER'); pg.wait_for_timeout(200)
    t=norm(pg.inner_text('main'))
    res['PER : MATLA pilotée Prudent par défaut']='0,89 %' in t and 'pilotée +0,35 %/an' in t
    pg.get_by_role('button',name='Annuler').first.click()
    # ── Ligne déjà détenue + secteur auto
    pg.locator('button[title="Ouvrir AV Linxea et ses lignes"]').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='Nouvel ordre',exact=False).first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('radio',name='Ligne déjà détenue').click(); pg.wait_for_timeout(200)
    pg.get_by_placeholder('Nom, ticker ou ISIN',exact=False).fill('LVMH'); pg.wait_for_timeout(900)
    pg.get_by_role('option',name='LVMH',exact=False).first.click(); pg.wait_for_timeout(500)
    t=norm(pg.inner_text('body'))
    print('DBG',[l for l in t.split('\n') if 'ecteur' in l][:5])
    res['secteur trouvé automatiquement']='Secteur Conso. cyclique · pays France (trouvés automatiquement)' in t
    pg.get_by_label('Quantité',exact=False).first.fill('3'); pg.get_by_label('PRU de ta banque',exact=False).fill('612,40'.replace(',','.'))
    pg.wait_for_timeout(200)
    t=norm(pg.inner_text('body'))
    res['pas de frais/TTF affichés']='Prix de revient de la ligne' in t and 'Total débité' not in t
    pg.screenshot(path=f'{OUT}/ligne_detenue.png')
    pg.get_by_role('button',name='Ajouter la ligne').click(); pg.wait_for_timeout(600)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    env=[e for e in s['brokerEnvelopes'] if e['name']=='AV Linxea'][0]; o=[o for o in s['brokerOrders'] if o['ticker']=='MC.PA'][0]
    print('DBG order',o)
    res['cash inchangé']=abs(env['cash']-10000)<0.01
    res['ordre initial sans frais']=o.get('initial') is True and o['fees']==0 and o['ttf']==0 and abs(o['price']-612.4)<1e-6
    t=norm(pg.inner_text('main'))
    res['PRU = 612,40']='612,40' in t
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
