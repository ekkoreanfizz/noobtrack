import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
SEARCH={'results':[{'symbol':'AI.PA','name':'Air Liquide','exchange':'Paris','type':'Action'},{'symbol':'AIR.PA','name':'Airbus SE','exchange':'Paris','type':'Action'}]}
def quotes(route):
    body=json.loads(route.request.post_data or '{}'); tick=(body.get('tickers') or [''])
    out=[{'ticker':t,'price':{'AI.PA':172.5}.get(t,36.37),'currency':'EUR','name':None} for t in tick]
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':out}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/search', lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps(SEARCH)))
    pg.route('**/api/stock-quotes', quotes)
    y=seed(pg)
    pg.get_by_role('button',name='Investissements').first.click()
    # Refonte : la page montre « Tes enveloppes » ; un clic sur une enveloppe ouvre sa vue avec ses lignes.
    pg.wait_for_function("document.querySelector('main') && document.querySelector('main').innerText.includes('Tes enveloppes')", timeout=10000)
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click()
    pg.wait_for_function("document.querySelector('main').innerText.includes('Lignes du PEA')", timeout=10000); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    lines=lambda: pg.locator('button[aria-label^="Plus d’actions pour"]').count()
    res['vue du PEA ouverte']='‹ Tous les comptes' in t and 'Lignes du PEA' in t
    res['8 lignes visibles sans fenêtre']=lines()==8
    res['lignes à compléter signalées']='2 lignes à compléter' in t
    res['fiscalité PEA : date à saisir']='date d’ouverture à renseigner' in t
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/invest.png'); pg.set_viewport_size({'width':1440,'height':900})
    # filtre
    pg.get_by_role('radiogroup',name='Filtrer').get_by_role('radio',name='Actions').click(); pg.wait_for_timeout(200)
    res['filtre actions : 3 lignes']=lines()==3
    pg.get_by_role('radiogroup',name='Filtrer').get_by_role('radio',name='Tout').click()
    # menu ⋯
    pg.get_by_role('button',name='Plus d’actions pour Veolia').click(); pg.wait_for_timeout(200)
    res['menu ⋯ visible']=pg.get_by_role('menuitem',name='Supprimer la ligne').is_visible()
    pg.keyboard.press('Escape')
    # vendre trop
    pg.get_by_role('button',name='Plus d’actions pour Veolia').click(); pg.get_by_role('menuitem',name='Vendre').click(); pg.wait_for_timeout(900)
    t=norm(pg.inner_text('body'))
    res['vendre : déjà détenu 15']='Déjà détenu : 15 titres' in t
    pg.get_by_label('Quantité',exact=False).first.fill('20'); pg.get_by_role('button',name='Enregistrer la vente').click(); pg.wait_for_timeout(300)
    res['vente > détenu refusée']='Tu ne détiens que 15 titres' in norm(pg.inner_text('body'))
    res['PEA : pas d’impôt']='Pas d’impôt à la vente' in norm(pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/drawer_vente.png')
    pg.get_by_role('button',name='Annuler').click()
    # nouvel ordre via recherche
    pg.get_by_role('button',name='+ Nouvel ordre').click(); pg.wait_for_timeout(400)
    pg.get_by_role('combobox',name='Rechercher un titre').fill('air'); pg.wait_for_timeout(800)
    res['recherche : résultats']=pg.get_by_role('option',name='Air Liquide').count()>0
    pg.screenshot(path=f'{OUT}/drawer_recherche.png')
    pg.get_by_role('option',name='Air Liquide').first.click(); pg.wait_for_timeout(1300)
    pg.get_by_label('Quantité',exact=False).first.fill('5'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('body'))
    res['cours auto 172,50']='862,50 €' in t
    pg.get_by_label('ISIN').count()
    pg.screenshot(path=f'{OUT}/drawer_achat.png')
    cash0=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]['brokerEnvelopes'][0]['cash']
    pg.get_by_role('button',name='Enregistrer l’achat').click(); pg.wait_for_timeout(600)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    res['achat enregistré']=any(o['ticker']=='AI.PA' and o['qty']==5 for o in s['brokerOrders'])
    res['cash débité']=abs(s['brokerEnvelopes'][0]['cash']-(cash0-862.5-fee if (fee:=next(o['fees'] for o in s['brokerOrders'] if o['ticker']=='AI.PA')) is not None else 0))<0.01
    # tous les comptes
    pg.get_by_role('button',name='‹ Tous les comptes').click(); pg.wait_for_timeout(400)
    res['vue tous les comptes']='Tes enveloppes' in pg.inner_text('main')
    # retrait
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(600)
    pg.get_by_role('button',name='Retirer').click(); pg.locator('input[inputmode=decimal]').last.fill('100'); pg.get_by_role('button',name='Retirer').last.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='Historique des opérations').first.click(); pg.wait_for_timeout(500)  # refonte : historique en fenêtre
    t=norm(pg.inner_text('body')); res['historique : RETRAIT −100']='RETRAIT' in t and '−100,00 €' in t
    m=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True); m.on('pageerror',lambda e: errs.append(str(e)[:300]))
    seed(m); m.get_by_role('button',name='Placements').click(); m.wait_for_timeout(600); m.screenshot(path=f'{OUT}/invest_mobile.png',full_page=False)
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs:',errs[:5])
