import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',lambda r: r.fulfill(status=200,content_type='application/json',body='{"quotes":[]}'))  # cours figés : montants des données d’exemple
    pg.route('**/api/search',lambda r: r.fulfill(status=200,content_type='application/json',body='{"results":[]}'))
    y=seed(pg)
    t=norm(pg.inner_text('main'))
    res['carte vide : définir']='Définir mon objectif' in t and 'Épargne versée en' not in t
    pg.get_by_text('Définir mon objectif').click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog',name='Mon objectif')
    d.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(200)
    res['montant obligatoire']='Indique le montant' in norm(d.inner_text())
    d.get_by_label('Nom',exact=True).fill('Apport'); d.get_by_label('Montant à atteindre (€)').fill('48104')
    d.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('main'))+norm(pg.get_by_role('progressbar').locator('xpath=ancestor::button').get_attribute('title') or '')
    # épargne 11 610 + placements (9 944 + 2 498,08 cash) = 24 052 → 50 %
    res['50 % de 48 104 €']='50 % de 48 104 €' in t and 'reste 24 052 €' in t and '/ 48 104 €' in t
    res['date estimée au rythme du budget']='À 500 €/mois :' in t
    pg.get_by_role('progressbar').locator('xpath=ancestor::button').click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog',name='Mon objectif'); d.get_by_label('Montant à atteindre (€)').fill('20000'); d.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(300)
    t=norm(pg.get_by_role('progressbar').locator('xpath=ancestor::button').get_attribute('title') or '')
    res['objectif atteint']='Atteint' in t
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    res['enregistré']=st['years'][y]['objective']['target']==20000
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
