import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, H, show_all_dash, show_all_invest
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def hist(route): route.fulfill(status=200,content_type='application/json',body=json.dumps({'benchmarks':[],'errors':{}}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/benchmark-history', hist)
    y=seed(pg); show_all_dash(pg); show_all_invest(pg)  # 1.9.0 : la projection fait partie des cartes masquées au départ
    t=norm(pg.inner_text('main'))
    res['projection sur l’accueil']='Projection' in t and 'Dans 20 ans' in t and 'par mois, à 6 % par an, tes livrets à 1,7 %, inflation : 2 % par an' in t
    pg.get_by_role('button',name='modifier',exact=True).first.click(); pg.wait_for_timeout(200)
    pg.get_by_label('Rendement / an').fill('0'); pg.get_by_label('Inflation / an').first.fill('0'); pg.get_by_label('Par mois').fill('100'); pg.get_by_label('Départ').fill('1000'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['projection 0 % : 1 000 + 240×100 = 25 000']='25 000 €' in t
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/accueil.png'); pg.set_viewport_size({'width':1440,'height':900})
    # épargne par année
    pg.get_by_role('button',name='Épargne').first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='Mouvements',exact=True).first.click(); pg.wait_for_timeout(300)  # les années s’ouvrent dans la page, sous le livret
    t=norm(pg.get_by_role('region',name='Mouvements · ').inner_text()); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    res['épargne par année']='Par année' in t and 'Intérêts estimés' in t and f'{y} (en cours)' in t
    # dividendes
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(800)
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(600)  # refonte : les lignes sont dans la vue d’un compte
    pg.get_by_role('button',name='Plus d’actions pour Veolia').click(); pg.get_by_role('menuitem',name='Ajouter un dividende').click(); pg.wait_for_timeout(300)
    dlg=pg.get_by_role('dialog',name='Ajouter un dividende')
    cash0=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]['brokerEnvelopes'][0]['cash']
    dlg.get_by_label('Montant net reçu (€)').fill('12,50'); dlg.get_by_role('button',name='Ajouter').click(); pg.wait_for_timeout(400)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    res['dividende enregistré']=len(s['dividends'])==1 and s['dividends'][0]['amount']==12.5
    res['liquidités +12,50']=abs(s['brokerEnvelopes'][0]['cash']-(cash0+12.5))<0.01
    pg.get_by_role('button',name='Frais',exact=True).click(); pg.wait_for_timeout(300)  # 1.9.23 : carte repliée
    t=norm(pg.inner_text('main'))
    res['carte dividendes']='Dividendes reçus' in t and 'Veolia 12,50 €' in t
    res['frais réels']=f'Frais réels {y}' in t and 'Payés en' in t
    sec=pg.locator('section',has_text='Dividendes reçus').first; sec.screenshot(path=f'{OUT}/dividendes.png')
    pg.locator('section',has_text='Frais réels').first.screenshot(path=f'{OUT}/frais.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
