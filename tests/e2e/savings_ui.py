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
    s0=st(pg,y); la=next(a for a in s0['savingsAccounts'] if a['name']=='Livret A')['id']
    full=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    full['years'][y]['budgetSavings'][1]['target']=f'savings:{la}'
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(full)); pg.reload(); pg.wait_for_timeout(1000)
    pg.get_by_role('button',name='Épargne').first.click(); pg.wait_for_timeout(600)
    t=norm(pg.inner_text('main'))
    res['total 11 610 €']='11 610 €' in t and '2 livrets' in t
    res['intérêts ≈ 197 €']='≈ +197 € d’intérêts par an' in t
    print([l for l in t.split('\n') if 'Taux' in l]); res['bandeau taux à jour']='taux à jour' in t and 'Livret A et LDDS à 1,7 %' in (pg.locator('span[title*="Livret A et LDDS"]').first.get_attribute('title') or '')
    res['place restante 14 950 €']='encore 14 950 € de place' in t
    res['budget relié : pas encore versé']='200 € / mois' in t and 'décembre : pas encore versé' in t
    res['mouvement de mars']=('versement de 5 800 € le 01/03/'+y) in t
    pg.screenshot(path=f'{OUT}/epargne.png',full_page=True)
    # versement 200 sur Livret A
    pg.get_by_role('button',name='Verser').first.click(); pg.wait_for_timeout(200)
    pg.get_by_label('Montant (€)').fill('200'); pg.wait_for_timeout(100)
    res['solde après affiché']='Solde après : 8 200,00 €' in norm(pg.inner_text('body'))
    pg.get_by_role('button',name='Enregistrer le versement').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['versé → budget à jour']='décembre : versé' in t and '8 200,00 €' in t
    # retrait trop grand
    pg.get_by_role('button',name='Retirer').nth(1).click(); pg.wait_for_timeout(200)
    pg.get_by_label('Montant (€)').fill('5000'); pg.get_by_role('button',name='Enregistrer le retrait').click(); pg.wait_for_timeout(200)
    res['retrait > solde refusé']='impossible de retirer plus' in norm(pg.inner_text('body'))
    pg.get_by_label('Montant (€)').fill('400'); pg.get_by_role('button',name='Enregistrer le retrait').click(); pg.wait_for_timeout(300)
    s=st(pg,y); ld=next(a for a in s['savingsAccounts'] if a['name']=='LDDS')
    res['retrait LDDS 3 210']=abs(ld['balance']-3210)<0.01
    # plafond
    pg.get_by_role('button',name='Verser').first.click(); pg.get_by_label('Montant (€)').fill('20000'); pg.wait_for_timeout(100)
    res['alerte plafond']='dépasse le plafond de Livret A' in norm(pg.inner_text('body'))
    pg.get_by_role('button',name='Annuler').last.click(); pg.wait_for_timeout(200)
    # suppression mouvement + annuler
    pg.get_by_role('button',name='Mouvements et années ›').nth(1).click(); pg.wait_for_timeout(300)  # refonte : les mouvements s’ouvrent dans chaque livret
    pg.get_by_role('button',name='Plus d’actions sur ce mouvement').first.click(); pg.get_by_role('menuitem',name='Supprimer le mouvement').click(); pg.wait_for_timeout(200)
    s=st(pg,y); ld=next(a for a in s['savingsAccounts'] if a['name']=='LDDS')
    print(ld, [norm(x) for x in pg.locator('div.grid',has_text='RETRAIT').all_inner_texts()][:2]); res['suppr retrait rend 400']=abs(ld['balance']-3610)<0.01
    pg.get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(200)
    s=st(pg,y); ld=next(a for a in s['savingsAccounts'] if a['name']=='LDDS')
    res['annuler la suppression']=abs(ld['balance']-3210)<0.01
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # ajouter un LEP
    pg.get_by_role('button',name='+ Ajouter un livret').click(); pg.wait_for_timeout(200)
    res['préréglage LEP 2,5 % (bloqué)']='Taux 2,5 % · plafond 10 000 €' in norm(pg.get_by_role('dialog').inner_text()) and pg.get_by_label('Taux net (%)').count()==0
    pg.get_by_label('Solde actuel (€)').fill('1000'); pg.get_by_role('button',name='Ajouter le livret').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['LEP ajouté, bandeau']='2,5 % net' in t and '3 livrets' in t
    # taux périmé
    full=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    for a in full['years'][y]['savingsAccounts']:
        if a['name']=='LDDS': a['rate']=2.4
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(full)); pg.reload(); pg.wait_for_timeout(900)
    pg.get_by_role('button',name='Épargne').first.click(); pg.wait_for_timeout(400)
    print([l for l in norm(pg.inner_text('main')).split('\n') if 'taux' in l.lower()][:3]); res['taux périmé signalé']='LDDS est à 2,4 % dans l’appli, le taux officiel est 1,7 %' in norm(pg.inner_text('main'))
    pg.get_by_role('button',name='Mettre les taux officiels').click(); pg.wait_for_timeout(300)
    res['taux corrigé']='taux à jour' in norm(pg.inner_text('main'))
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/epargne_mobile.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
