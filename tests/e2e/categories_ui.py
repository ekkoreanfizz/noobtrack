# Catégories du Budget : ordre alphabétique, anciens noms repris, « Remboursement » pour l'argent reçu. Opérations fictives.
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=str(seed(pg)); data=lambda: json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
    try:
        L=[('SUPERMARCHE FICTIF',-212.4,'Courses'),('OPERATEUR FICTIF',-19.99,'Internet/Tél'),('BAR FICTIF',-38,'Sorties'),('CINEMA FICTIF',-22,'Loisirs'),('NAVETTE FICTIVE',-45,'Transport (abonnement)'),('BOUTIQUE FICTIVE',-80,'Shopping'),('BOUTIQUE FICTIVE',30,'Shopping'),('EMPLOYEUR FICTIF',2000,'Revenu')]
        ops=[dict(id=f'c{i}',key=f'c{i}',date=f'{y}-12-{3+i:02d}',label=l,raw=l,amount=a,category=c) for i,(l,a,c) in enumerate(L)]
        pg.evaluate("([y,ops])=>{const k='fin-tracker-v2',d=JSON.parse(localStorage.getItem(k)),s=d.years[y];delete s.budgetCategories;s.realOps=ops;s.merchantRules={'BAR FICTIF':'Sorties'};localStorage.setItem(k,JSON.stringify(d))}",[y,ops])
        pg.reload(); pg.get_by_role('button',name='Budget').first.click(); pg.get_by_role('button',name='Voir les 8 opérations').click()
        refund=pg.get_by_label('Catégorie de BOUTIQUE FICTIVE').first; refund.wait_for()
        t=norm(pg.inner_text('main')); res['anciens noms repris, Sorties avec Loisirs']='Internet et téléphone' in t and '60,00 €' in t and 'Internet/Tél' not in t
        opts=refund.locator('optgroup').first.locator('option').all_inner_texts(); key=lambda s:s.lower().replace('é','e').replace('ê','e').replace('ô','o')
        res['ordre alphabétique, Autre à la fin']=opts[-1]=='Autre' and [key(o) for o in opts[:-1]]==sorted(key(o) for o in opts[:-1]) and len(opts)>20
        res['Remboursement pour l’argent reçu seulement']=refund.locator('option[value="Remboursement"]').count()==1 and pg.get_by_label('Catégorie de BAR FICTIF').locator('option[value="Remboursement"]').count()==0
        hero=lambda: norm(pg.get_by_role('heading',name='Tes dépenses').locator('..').inner_text()); before=hero()
        refund.select_option('Remboursement'); pg.get_by_text('30,00 € reçus').wait_for()
        s=data(); shop=[o['category'] for o in s['realOps'] if o['label']=='BOUTIQUE FICTIVE']
        res['l’achat garde sa catégorie']=shop==['Shopping','Remboursement'] and s['merchantRules'].get('BOUTIQUE FICTIVE+')=='Remboursement'
        res['total des dépenses inchangé']=hero()==before
        if len(sys.argv)>1:
            pg.evaluate("document.querySelectorAll('select option').length"); pg.get_by_text('30,00 € reçus').scroll_into_view_if_needed(); pg.screenshot(path=sys.argv[1]+'/budget-remboursement.png')
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
