import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    st['years'][y]['realEstateAssets'].append({'id':'loc','name':'Studio','kind':'Investissement locatif','estimatedValue':120000,'purchasePrice':100000,'purchaseDate':'2020-01-01','monthlyRent':550,'monthlyCharges':40,'loanInitialCapital':0,'loanRate':0,'loanDurationMonths':0,'loanMonthlyPayment':0,'loanMonthlyInsurance':0,'remainingCredit':0})
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(1200)
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(600)
    t=norm(pg.inner_text('main'))
    res['loyer repris de l’Immobilier']='Loyer Studio' in t and '3 550,00 €' in t
    for _ in range(11): pg.get_by_role('button',name='Mois précédent').click()
    pg.wait_for_timeout(200)
    pg.get_by_role('button',name='Plus d’actions pour Salaire').click(); pg.get_by_role('menuitem',name='Type et rythme').click()
    pg.get_by_label('Type de Salaire').select_option('salaire')
    pg.get_by_role('button',name='Ajouter un revenu').click(); pg.wait_for_timeout(150)
    pg.locator('input[aria-label="Nom"]:focus').fill('Prime annuelle')
    pg.get_by_label('Type de Prime annuelle').select_option('prime')
    pg.get_by_label('Rythme de Prime annuelle').select_option(label='Par an, en mars')
    pg.get_by_label('Montant Prime annuelle').fill('2400'); pg.wait_for_timeout(200)
    for _ in range(11): pg.get_by_role('button',name='Mois suivant').click()
    pg.wait_for_timeout(200)
    t=norm(pg.inner_text('main'))
    res['prime en mars : pas comptée en décembre']='3 550,00 €' in t and 'Versé en mars' in t
    for _ in range(9): pg.get_by_role('button',name='Mois précédent').click()
    pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['mars : +2 400 €']='Mars' in t and '5 950,00 €' in t
    for _ in range(9): pg.get_by_role('button',name='Mois suivant').click()
    for _ in range(11): pg.get_by_role('button',name='Mois précédent').click()
    pg.wait_for_timeout(200)
    pg.get_by_label('Rythme de Prime annuelle').select_option(label='Par an, lissé'); pg.wait_for_timeout(200)
    res['lissé : 200 €/mois']='Lissé : 200,00 € par mois' in norm(pg.inner_text('main'))
    pg.get_by_label('Rythme de Prime annuelle').select_option(label='Chaque mois'); pg.wait_for_timeout(200)
    res['passage mensuel : 2 400 → 200']=pg.get_by_label('Montant Prime annuelle').input_value()=='200'
    pg.get_by_label('Rythme de Prime annuelle').select_option(label='Par an, en juin'); pg.wait_for_timeout(200)
    res['retour annuel : 200 → 2 400']=pg.get_by_label('Montant Prime annuelle').input_value()=='2400'
    pg.screenshot(path=f'{OUT}/revenus_type.png',clip={'x':240,'y':480,'width':1200,'height':330})
    # Fiscalité
    pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(500)
    t=norm(pg.inner_text('main'))
    res['fiscalité : rien d’inventé, suggestion budget']='38 400 €' in t and 'D’après ton budget' in t
    inc=pg.get_by_label('Revenu net imposable de l’année'); inc.fill('41000'); pg.wait_for_timeout(200)
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(300); pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(400)
    res['fiscalité : revenu gardé']=pg.get_by_label('Revenu net imposable de l’année').input_value()=='41000'
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
