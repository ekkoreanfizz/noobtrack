import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def state(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    pg.get_by_role('button',name='Épargne').first.click(); pg.wait_for_timeout(600)
    bal=lambda: next(a['balance'] for a in state(pg,y)['savingsAccounts'] if a['name']=='Livret A')
    b0=bal()
    # Versement passé, déjà compris dans le solde
    pg.get_by_role('button',name='Mouvements',exact=True).first.click(); pg.get_by_role('button',name='+ Ancien versement').click(); pg.wait_for_timeout(400)
    d=pg.get_by_role('dialog'); d.get_by_label('Montant (€)').fill('500'); d.get_by_label('Date').fill(f'{y}-01-05')
    res['ancien versement : dit que le solde ne bouge pas']='Le solde ne bouge pas' in norm(d.inner_text())
    d.get_by_role('button',name='Enregistrer le versement').click(); pg.wait_for_timeout(300)
    res['déjà compris : solde inchangé']=bal()==b0
    def moves():  # les mouvements s’ouvrent dans la page, sous le livret
        m=pg.get_by_role('region',name='Mouvements · Livret A')
        if not m.count(): pg.get_by_role('button',name='Mouvements',exact=True).first.click()
        m.wait_for(); return m
    t=moves().inner_text(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    res['marqué dans la liste']='déjà dans le solde' in t
    # Intérêts
    pg.get_by_role('button',name='Plus d’actions pour Livret A').click(); pg.get_by_role('menuitem',name='Noter les intérêts reçus').click(); pg.wait_for_timeout(400)
    d=pg.get_by_role('dialog'); d.get_by_label('Montant (€)').fill('10')
    d.get_by_role('button',name='Enregistrer les intérêts').click(); pg.wait_for_timeout(300)
    res['intérêts : solde +10']=abs(bal()-(b0+10))<1e-6
    t=moves().inner_text(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    res['intérêts : libellé']='Intérêts' in t
    # Corriger un versement ajouté par erreur au solde
    pg.get_by_label('Montant à verser ou retirer, Livret A').fill('70'); pg.get_by_role('button',name='Verser').first.click(); pg.wait_for_timeout(300)
    res['versement normal : +70']=abs(bal()-(b0+80))<1e-6
    d=moves(); d.get_by_role('button',name='Plus d’actions sur ce mouvement').first.click(); pg.wait_for_timeout(200)
    pg.get_by_role('menuitem',name='Déjà compris dans le solde (le retirer du solde)').click(); pg.wait_for_timeout(300)
    res['corrigé : retiré du solde']=abs(bal()-(b0+10))<1e-6
    pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','livret_mouvements.png')); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # Objectif de l'année
    s=state(pg,y)
    dep=sum(x['amount'] for x in s['savingsDeposits'] if not x.get('interest') and x['date'].startswith(str(y)))
    inv=sum((-1 if (o['side']=='sell' or o['name'].lower().startswith('retrait')) else 1)*o['qty']*o['price'] for o in s['brokerOrders'] if o['ticker'] in ('DEPOT','DCA') and not o.get('initial') and o['date'].startswith(str(y)))
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(500)
    pg.get_by_text('Définir mon objectif').click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog',name='Mon objectif')
    d.get_by_label('Ce qui compte').select_option('annee'); pg.wait_for_timeout(100)
    res['pas de date pour l’objectif de l’année']=d.get_by_label('Pour quand ? (facultatif)').count()==0
    d.get_by_label('Montant à atteindre (€)').fill('100000'); d.get_by_label(f'Déjà mis de côté en {y}',exact=False).fill('1000')
    d.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(300)
    want=round(dep+inv+1000)
    t=norm(pg.inner_text('main'))+norm(pg.get_by_role('progressbar').locator('xpath=ancestor::button').get_attribute('title') or '')
    shown=f"{want:,}".replace(',',' ')+' €'
    res[f'objectif : {shown} (versements de l’année + 1000, sans solde ni intérêts)']=shown in t and f'en {y}' in t
    res['objectif : mensualité jusqu’à fin d’année']=f'd’ici fin {y}' in t
    o=state(pg,y)['objective']; res['enregistré avec « avant l’appli »']=o['measure']=='annee' and o['before']=={'year':int(y),'amount':1000}
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    b.close()
