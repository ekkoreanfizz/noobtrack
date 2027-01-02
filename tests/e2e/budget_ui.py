import json,re,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def st(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    pg.get_by_role('button',name='Budget').first.click(); pg.locator('main').get_by_text('Crédit Appartement').first.wait_for(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['mois courant + budget type']=f'Décembre {y}' in t and 'suit le budget type' in t
    res['crédit repris (829,87 €)']='Crédit Appartement' in t and '829,87 €' in t
    # budget type : ajouter des dépenses courantes
    pg.get_by_role('button',name='Modifier le budget type').click(); pg.wait_for_timeout(300)
    res['mode budget type']='Sert à tous les mois que tu n’as pas modifiés' in norm(pg.inner_text('main'))
    for n,a,c in [('Courses','450','Alimentation'),('Transport','150','Transport'),('Sorties','200','Loisirs')]:
        pg.get_by_role('button',name='Ajouter une dépense courante').click(); pg.wait_for_timeout(150)
        pg.locator('input[aria-label="Nom"]:focus').fill(n)
        pg.get_by_label(f'Montant {n}').fill(a)
    # relier l'épargne
    pg.get_by_role('button',name='Plus d’actions pour PEA').click(); pg.get_by_role('menuitem',name='Choisir le compte').click(); pg.get_by_role('button',name='Plus d’actions pour Livret A').click(); pg.get_by_role('menuitem',name='Choisir le compte').click(); pg.get_by_label('Compte de PEA').select_option(label='PEA'); pg.get_by_label('Compte de Livret A').select_option(label='Livret A'); pg.wait_for_timeout(200)
    s=st(pg,y)
    res['budget type enregistré']=len([e for e in s['budgetExpenses'] if e['kind']=='courante'])==3 and not s.get('budgetMonths')
    res['épargne reliée']=s['budgetSavings'][0].get('target','').startswith('broker:') and s['budgetSavings'][1].get('target','').startswith('savings:')
    pg.get_by_role('button',name='Retour à décembre').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['bandeau dépenses 1 710 €']='1 710 €' in t
    res['reste libre 790 €']='Reste libre prévu ce mois' in t and '790 €' in t
    res['note PEA : 200 € programmés le 28 · 100 € à compléter']=bool(re.search(r'200,00 € programmés le 28/\d\d · 100,00 € à compléter', t))
    res['note Livret A : pas encore versé']='Pas encore versé ce mois' in t
    res['taux d’épargne 16,7 %']='16,7 %' in t
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/budget.png'); pg.set_viewport_size({'width':1440,'height':900})
    # modifier ce mois seulement
    pg.get_by_role('radio',name='décembre seulement').click(); pg.get_by_label('Montant Courses').fill('500'); pg.wait_for_timeout(200)
    s=st(pg,y); m=str(11)
    res['modif → décembre a ses montants']=m in (s.get('budgetMonths') or {}) and next(e for e in s['budgetExpenses'] if e['name']=='Courses')['amount']==450
    res['texte « a ses propres montants »']='Décembre a ses propres montants' in norm(pg.inner_text('main'))
    pg.get_by_role('button',name='Mois précédent').click(); pg.wait_for_timeout(200)
    res['novembre suit le type (450)']=pg.get_by_label('Montant Courses').input_value()=='450'
    pg.get_by_role('button',name='Mois suivant').click(); pg.wait_for_timeout(200)
    # supprimer + annuler
    pg.get_by_role('button',name='Plus d’actions pour Sorties').click(); pg.get_by_role('menuitem',name='Supprimer').click(); pg.wait_for_timeout(200)
    res['toast annuler']='« Sorties » supprimée' in norm(pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/budget_undo.png')
    pg.get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(200)
    res['annuler rend la ligne']=pg.get_by_label('Montant Sorties').count()==1
    pg.get_by_role('button',name='Revenir au budget type').click(); pg.wait_for_timeout(200)
    s=st(pg,y)
    res['revenir au type']=str(11) not in (s.get('budgetMonths') or {}) and pg.get_by_label('Montant Courses').input_value()=='450'
    # saisie avec virgule
    pg.get_by_label('Montant Électricité').fill('80,5'); pg.wait_for_timeout(200)
    s=st(pg,y); res['virgule acceptée']=next(e for e in s['budgetMonths']['11']['budgetExpenses'] if e['name']=='Électricité')['amount']==80.5
    # mobile
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(400)
    pg.screenshot(path=f'{OUT}/budget_mobile.png',full_page=False)
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
