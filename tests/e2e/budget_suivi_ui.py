# Dépenses gardées d'un mois à l'autre, lignes restées en décembre reprises en janvier, réserve, anneau et flux d'un mois importé. Données fictives.
import json,os,sys,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=int(seed(pg))
    # Comme avant la correction : seul le loyer dans le budget type, le reste noté en décembre seulement.
    pg.evaluate("""(y)=>{const k='fin-tracker-v2',m=JSON.parse(localStorage.getItem(k)),s=m.years[y];
      const e=(id,name,category,kind,amount)=>({id,name,category,kind,amount});
      const rent=e('r','Loyer','Loyer','fixe',750); delete s.budgetCarried; delete s.budgetCategories; s.realEstateAssets=[]; s.loans=[]; s.budgetExpenses=[rent]; s.incomeSources=[]; s.budgetSavings=[];
      s.budgetMonths={11:{incomeSources:[{id:'i',name:'Salaire',amount:2400}],budgetSavings:[{id:'v',name:'Livret A',amount:200}],budgetExpenses:[rent,e('a','Électricité','Énergie','fixe',80),e('b','Téléphone','Internet/Tél','fixe',20),e('c','Courses','Alimentation','courante',400)]}};
      const o=(d,a,c,l)=>({id:d+l,date:d,label:l,raw:l,amount:a,category:c,key:d+l});
      s.realOps=[o(y+'-11-02',2400,'Revenu','SALAIRE'),o(y+'-11-04',-750,'Loyer','LOYER'),o(y+'-11-06',-82,'Énergie','EDF'),o(y+'-11-09',-460,'Alimentation','CARREFOUR'),o(y+'-11-20',-190,'Loisirs','FNAC')];
      localStorage.setItem(k,JSON.stringify(m))}""",y)
    pg.clock.install(time=datetime.datetime(y+1,1,2,10,0)); pg.reload(); pg.wait_for_timeout(2000)
    try:
        st=lambda: json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years']
        go=lambda n: pg.locator('aside nav').get_by_role('button',name=n).first.click()
        hero=pg.get_by_role('region',name='Budget du mois'); t=lambda: norm(hero.inner_text())
        nx=lambda: pg.get_by_role('button',name='Mois suivant').click(); pv=lambda: pg.get_by_role('button',name='Mois précédent').click()
        go('Budget'); hero.wait_for()
        res['novembre importé : anneau ou flux']=f'Novembre {y}' in t() and hero.get_by_role('radio',name='Anneau').is_checked()
        hero.get_by_role('radio',name='Anneau').click(); hero.get_by_role('img',name='Répartition du budget').wait_for()
        res['anneau des vraies dépenses']='832 €' in t() and '650 €' in t() and '918 €' in t()
        pg.screenshot(path=f'{OUT}/suivi_anneau.png')
        hero.get_by_role('radio',name='Flux').click(); pg.wait_for_timeout(600); res['flux des vraies dépenses']='Alimentation' in t() and 'Il manque' not in t()
        pg.screenshot(path=f'{OUT}/suivi_flux.png')
        nx(); nx(); pg.wait_for_timeout(500)
        res['janvier reprend les lignes de décembre']=f'Janvier {y+1}' in t() and '1 250 €' in t() and pg.get_by_label('Montant Électricité').input_value()=='80'
        said=pg.get_by_role('group',name='Mois repris'); res['janvier : montants de décembre repris, à valider']='Tes montants de décembre sont repris.' in norm(said.inner_text())
        pg.screenshot(path=f'{OUT}/simple_janvier.png'); said.get_by_role('button',name='Oui, tout est bon').click(); pg.wait_for_timeout(300)
        res['validé : la question part']=said.count()==0 and st()[str(y+1)].get('budgetChecked')==f'{y+1}-01'
        res['lignes reprises sous le nouveau nom de catégorie']='Internet et téléphone' in t() and 'Internet/Tél' not in t()
        res['anneau en janvier']=hero.get_by_role('radio',name='Anneau').count()==1
        pg.screenshot(path=f'{OUT}/suivi_janvier.png')
        pg.get_by_label('Montant Téléphone').fill('30'); pg.get_by_role('button',name='Ajouter une dépense fixe').click(); pg.locator('input[aria-label="Nom"]:focus').fill('Assurance'); pg.get_by_label('Montant Assurance').fill('45')
        nx(); pg.wait_for_timeout(300)
        res['février garde la nouvelle dépense et le nouveau montant']=pg.get_by_label('Montant Assurance').input_value()=='45' and pg.get_by_label('Montant Téléphone').input_value()=='30'
        pg.get_by_role('radio',name='février seulement').click(); pg.get_by_label('Montant Courses').fill('600'); nx(); pg.wait_for_timeout(300)
        res['« février seulement » : mars inchangé']=pg.get_by_label('Montant Courses').input_value()=='400' and pg.get_by_role('radio',name='mars et les mois suivants').is_checked()
        for _ in range(3): pv()
        pg.wait_for_timeout(300); res['décembre inchangé']=f'Décembre {y}' in t() and pg.get_by_label('Montant Téléphone').input_value()=='20' and pg.get_by_label('Montant Assurance').count()==0
        pg.get_by_role('button',name='Plus d’actions pour Électricité').click(); pg.get_by_role('menuitem',name='Supprimer').click(); pg.wait_for_timeout(200)
        gone=not any(e['id']=='a' for e in st()[str(y+1)]['budgetExpenses'])
        pg.get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(300)
        res['supprimer puis annuler, sur les deux années']=gone and any(e['id']=='a' for e in st()[str(y+1)]['budgetExpenses']) and pg.get_by_label('Montant Électricité').count()==1
        go('Épargne'); card=pg.get_by_text('Ta réserve de sécurité').first; card.scroll_into_view_if_needed(); pg.wait_for_timeout(500)
        m=norm(pg.inner_text('main')); res['réserve : vraies dépenses de novembre']='6 mois × 1 482 €' in m and 'dépensé en novembre, d’après tes relevés' in m and '8 892 €' in m and 'Réserve atteinte, avec 2 718 € de plus' in m
        pg.get_by_role('region',name='Ta réserve de sécurité').or_(pg.locator('[data-glide=reserve]')).first.screenshot(path=f'{OUT}/suivi_reserve.png')
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
