import os,sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
MOCK={'results':{'SGO.PA':{'currency':'EUR','dividends':[{'date':'2026-06-10','amount':2.2}]},
                 'VIE.PA':{'currency':'EUR','dividends':[{'date':'2026-05-14','amount':1.4}]},
                 'BESI.AS':{'currency':'EUR','dividends':[{'date':'2026-07-01','amount':0.5},{'date':'2026-10-01','amount':0.5}]},
                 'CW8.PA':{'currency':'EUR','dividends':[]}}}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    calls=[]
    def handler(route):
        calls.append(json.loads(route.request.post_data or '{}')); route.fulfill(status=200,content_type='application/json',body=json.dumps(MOCK))
    pg.route('**/api/dividends',handler)
    y=seed(pg)
    pg.evaluate("sessionStorage.clear()")
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Investissements")')).click(); pg.wait_for_timeout(800); pg.get_by_role('tab',name='Dividendes',exact=True).click(); pg.wait_for_timeout(1500)  # onglet Dividendes
    res['recherche auto à l’ouverture']=len(calls)==1 and calls[0].get('from','')<=f'{y}-06-01'
    t=norm(pg.inner_text('main'))
    res['bandeau 3 dividendes trouvés']='3 dividendes trouvés' in t
    res['à venir : 3 versements estimés']='par mois en moyenne' in t and 'juin' in t and 'oct' in t
    pg.screenshot(path='out/div_card.png')
    pg.get_by_role('button',name='Vérifier ›').click(); pg.wait_for_timeout(400)
    d=pg.get_by_role('dialog'); dt=norm(d.inner_text())
    res['Saint-Gobain 16 actions 35,20']='Saint-Gobain' in dt and d.get_by_label('Montant reçu pour Saint-Gobain du 10/06/2026').input_value()=='35,20'
    res['BESI deux versements (juillet et octobre)']='01/07/2026' in dt and '01/10/2026' in dt
    res['Veolia avant achat : absent']='Veolia' not in dt
    d.screenshot(path='out/div_found.png')
    d.get_by_label('Garder BESI du 01/07/2026').uncheck()
    d.get_by_label('Montant reçu pour BESI du 01/10/2026').fill('2,13')
    cash0=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]['brokerEnvelopes'][0]['cash']
    d.get_by_role('button',name='Ajouter les 2').click(); pg.wait_for_timeout(500)
    s=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
    divs=s.get('dividends',[])
    res['2 dividendes ajoutés']=len(divs)==2 and sorted(round(x['amount'],2) for x in divs)==[2.13,35.2]
    res['décoché ignoré']=s.get('dividendsIgnored')==[s['brokerEnvelopes'][0]['id']+'|BESI.AS|2026-07-01']
    res['liquidités +37,33']=abs(s['brokerEnvelopes'][0]['cash']-(cash0+37.33))<0.01
    pg.get_by_role('button',name='Voir, chercher ou ajouter ›').click(); pg.wait_for_timeout(400); pg.get_by_role('button',name='Chercher',exact=True).click(); pg.wait_for_timeout(800)
    res['nouvelle recherche : plus rien']='Aucun nouveau dividende' in norm(pg.get_by_role('dialog').last.inner_text())
    # recherche dans l'historique (historique ouvert dans la page)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.get_by_role('dialog').count(): pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.get_by_role('tab',name='Mes comptes').click(); pg.wait_for_timeout(400)
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(600)
    pg.get_by_role('button',name='Historique des opérations').first.click(); pg.wait_for_timeout(500)
    h=pg.get_by_role('region',name='Historique · ')
    h.get_by_label('Chercher dans l’historique').fill('saint'); pg.wait_for_timeout(300)
    t=norm(h.inner_text())
    res['recherche historique : saint → 1']='1 opération trouvée' in t
    h.get_by_label('Chercher dans l’historique').fill('772,6'); pg.wait_for_timeout(300)
    res['recherche par montant 772,6 → BESI']='1 opération trouvée' in norm(h.inner_text()) and 'BESI · 5' in norm(h.inner_text())
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs); b.close()
