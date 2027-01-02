"""Sous-secteurs des ETF (Investissements, carte Secteurs) : chiffres inventés."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; asked=[]; down=[True]
SECT={'Information Technology':{'Software':30,'Semiconductors & Semiconductor Equipment':20,'It Services':5,'Communications Equipment':1},'Financials':{'Banks':10,'Insurance':5}}
def act(route):
    i=json.loads(route.request.post_data)['id']; asked.append(i)
    route.fulfill(status=502,content_type='application/json',body='{}') if down[0] else route.fulfill(status=200,content_type='application/json',body=json.dumps({'asOf':'2026-12-24','sectors':SECT}))
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/indice-activites',act); pg.route('**/api/stock-quotes',lambda r: r.fulfill(status=200,content_type='application/json',body='{"quotes":[]}'))
    seed(pg)
    # Un PER qui n'a que des fonds, à côté du PEA.
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); y=st['years'][str(st['currentYear'])]
    y['brokerEnvelopes'].append({'id':'per1','name':'PER','kind':'PER','cash':0})
    for l in y['holdings']+y['brokerOrders']:
        if l['ticker']=='PAEEM.PA': l['envelopeId']='per1'
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",json.dumps(st)); pg.reload(); pg.wait_for_timeout(500)
    def go(k):
        pg.get_by_role('button',name='Investissements').first.click()
        g=pg.get_by_role('radiogroup',name='Secteurs et pays de'); g.wait_for(); g.get_by_role('radio',name=k).click()
        pg.get_by_role('radiogroup',name='Détail des secteurs').get_by_role('radio',name='Sous-secteurs').click()
    card=pg.get_by_role('region',name='Secteurs',exact=True)
    go('ETF et fonds')
    card.get_by_text('n’ont pas pu être lus',exact=False).wait_for()
    res['site injoignable : dit, rien d’inventé']='Semi-conducteurs' not in card.inner_text() and 'Technologie' in card.inner_text()
    down[0]=False; pg.reload(); pg.wait_for_timeout(500); go('ETF et fonds')
    tech=card.locator('li[data-sector="Technologie"]'); tech.get_by_text('Semi-conducteurs',exact=True).wait_for()
    res['ETF : secteur et ses 3 premiers sous-secteurs']='Logiciels' in tech.inner_text() and 'Équipement télécom' not in tech.inner_text()
    res['date des listes']='24/12/2026' in card.inner_text()
    res['pas de bloc « Autres »']=card.locator('li[data-sector="Autres"]').count()==0
    card.get_by_role('button',name='Tout voir').click(); tech.get_by_text('Équipement télécom').wait_for()
    res['Tout voir : tous les sous-secteurs']=True
    pg.get_by_role('radiogroup',name='Secteurs et pays de').get_by_role('radio',name='Actions').click()
    card.get_by_text('les actions (hors ETF et fonds)').wait_for()
    res['actions : pas de listes d’indices']='State Street' not in card.inner_text()
    n=len(asked); pg.reload(); pg.wait_for_timeout(500); go('ETF et fonds'); tech.get_by_text('Semi-conducteurs',exact=True).wait_for()
    res['gardé une semaine']=len(asked)==n
    # « Tout » : l'action BESI s'ajoute aux ETF dans la même ligne, plus de bloc « Tes ETF et fonds ».
    go('Tout'); tech.get_by_text('Semi-conducteurs',exact=True).wait_for()
    res['Tout : ETF et actions dans les mêmes secteurs']='Tes ETF et fonds' not in card.inner_text()
    dlg=card.get_by_role('dialog'); part=tech.locator('[data-sub="Semi-conducteurs"]')
    def away(box): pg.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
    for nom,cible in (('secteur',tech.get_by_role('button').first),('sous-secteur',part)):
        cible.dblclick(); dlg.wait_for(); t=dlg.inner_text()
        res[f'{nom} : double-clic, tes lignes dedans']='MSCI World' in t and '€' in t
        away(dlg.bounding_box()); pg.wait_for_timeout(500)
        res[f'{nom} : la bulle reste ouverte avec la souris dessus']=dlg.count()==1
        pg.mouse.move(5,5); dlg.wait_for(state='detached',timeout=3000)
        res[f'{nom} : la souris s’en va, la bulle se ferme']=True
    pays=pg.get_by_role('region',name='Pays',exact=True); pays.locator('path[data-country="États-Unis"]').dblclick(); pays.get_by_role('dialog').wait_for()
    pg.mouse.move(5,5); pays.get_by_role('dialog').wait_for(state='detached',timeout=3000); res['carte des pays : pareil']=True
    for compte in ('PEA','PER'):
        back=pg.get_by_role('button',name='‹ Tous les comptes')
        if back.count(): back.click()
        pg.locator(f'button[title="Ouvrir {compte} et ses lignes"]').click()
        fold=pg.get_by_role('button',name=f'Secteurs et pays du {compte}'); fold.wait_for()
        if fold.get_attribute('aria-expanded')!='true': fold.click()
        pg.locator('li[data-sector] [data-sub="Semi-conducteurs"]').first.wait_for()
        res[f'{compte} : sous-secteurs dans le compte']=True
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK' if v else 'KO',k)
    if errs: print(errs)
    b.close()
