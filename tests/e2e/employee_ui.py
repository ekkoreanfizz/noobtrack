import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def st(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    # ancien format : solde sur une enveloppe « entreprise »
    full=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=full['years'][y]
    s.pop('employeePlans',None); s.pop('employeeMoves',None); s['envelopes'].append({'id':'11111111-1111-4111-8111-111111111111','name':'PERCO','kind':'entreprise','balance':5000})
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(full)); pg.reload(); pg.wait_for_timeout(1000)
    pg.get_by_role('button',name='Épargne salariale').first.click(); pg.wait_for_timeout(500)
    t=norm(pg.inner_text('main'))
    res['ancien solde repris en plan PERCO']='5 000,00 €' in t and 'PERCO' in t
    # ajouter un PEE
    pg.get_by_role('button',name='+ Ajouter un plan').click(); pg.wait_for_timeout(200)
    pg.get_by_label('Nom').fill('PEE Groupe'); pg.get_by_label('Gestionnaire').fill('Amundi'); pg.get_by_label('Solde du relevé (€)').fill('9 300'); pg.get_by_label('Dont disponible (€)').fill('4200')
    pg.get_by_role('button',name='Ajouter le plan').click(); pg.wait_for_timeout(800)
    t=norm(pg.inner_text('main'))
    res['PEE ajouté']='PEE Groupe' in t and 'chez Amundi' in t and '4 200 € disponibles' in t
    res['total 14 300 €']='14 300 €' in t
    res['plafond abondement PEE 3 845 € (8 % du PASS), PERCO 7 690 €']='plafond légal 3 845 €' in t and 'plafond légal 7 690 €' in t
    # versements
    def move(plan,kind,amount):
        pg.get_by_role('button',name='Verser',exact=True).first.click(); pg.wait_for_timeout(200)
        sels=pg.locator('select')
        pg.get_by_label('Plan').select_option(label=plan); pg.get_by_label('Type').select_option(kind); pg.locator('main, [role=dialog]').get_by_label('Montant').fill(amount)
        pg.get_by_role('button',name='Enregistrer').last.click(); pg.wait_for_timeout(250)
    move('PEE Groupe','versement','1000'); move('PEE Groupe','abondement','1000'); move('PEE Groupe','interessement','1450'); move('PERCO','versement','600')
    t=norm(pg.inner_text('main'))
    res['solde PEE 12 750']='12 750,00 €' in t
    res['abondement 1 000 reçus']='Abondement 2026\n1 000 €' in t
    # retrait trop grand
    pg.get_by_role('button',name='Verser',exact=True).first.click(); pg.get_by_label('Type').select_option('retrait'); pg.locator('main, [role=dialog]').get_by_label('Montant').fill('99999'); pg.get_by_role('button',name='Enregistrer').last.click(); pg.wait_for_timeout(200)
    res['retrait > solde refusé']='impossible de retirer plus' in norm(pg.inner_text('body'))
    pg.get_by_role('button',name='Annuler').last.click()
    # relevé
    pg.get_by_role('button',name='Mettre à jour le solde').first.click(); pg.wait_for_timeout(200)
    pg.get_by_label('Nouveau solde').fill('5100'); pg.get_by_role('button',name='Enregistrer').last.click(); pg.wait_for_timeout(300)
    s=st(pg,y); pl={x['name']:x for x in s['employeePlans']}
    res['relevé : solde remplacé']=pl['PERCO']['balance']==5100
    # suppression d'un mouvement + annuler
    pg.get_by_role('button',name='Mouvements et années ›').nth(1).click(); pg.wait_for_timeout(300)  # refonte : mouvements dans chaque plan
    pg.get_by_role('button',name='Plus d’actions sur ce mouvement').nth(1).click(); pg.get_by_role('menuitem',name='Supprimer le mouvement').click(); pg.wait_for_timeout(200)
    s=st(pg,y); pl2={x['name']:x for x in s['employeePlans']}
    pg.get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(200)
    s=st(pg,y); pl3={x['name']:x for x in s['employeePlans']}
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    res['suppression avant relevé : solde du relevé gardé']=pl2['PERCO']['balance']==5100 and pl3['PERCO']['balance']==5100 and len(s['employeeMoves'])==5
    pg.screenshot(path=f'{OUT}/epargne_salariale.png',full_page=True)
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/epargne_salariale.png')
    pg.set_viewport_size({'width':1440,'height':900})
    # fiscalité
    pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(300)
    res['fiscalité : ancien PERCO non déductible']='versés sur ton PER collectif' not in norm(pg.inner_text('main')) and 'Simuler une baisse d’impôt' in norm(pg.inner_text('main'))
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(300)
    res['vue d’ensemble : menu 17 850 €']='17 850 €' in norm(pg.inner_text('body'))
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
