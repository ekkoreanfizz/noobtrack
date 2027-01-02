# Budget d'un mois importé : cases à cocher de l'anneau, dépenses sans objectif, bouton d'import. Opérations fictives.
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ').replace('\n',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=str(seed(pg))
    try:
        L=[('EMPLOYEUR FICTIF',3000,'Revenu'),('BAILLEUR FICTIF',-500,'Loyer'),('ENERGIE FICTIVE',-100,'Énergie'),('SUPERMARCHE FICTIF',-210,'Courses'),('RESTO FICTIF',-140,'Restaurants'),('BOUTIQUE FICTIVE',-70,'Shopping'),('NAVETTE FICTIVE',-90,'Transports'),('CINEMA FICTIF',-30,'Loisirs'),('PHARMACIE FICTIVE',-25,'Santé'),('COIFFEUR FICTIF',-20,'Beauté'),('FLEURS FICTIVES',-15,'Cadeaux')]
        ops=[dict(id=f'o{i}',key=f'o{i}',date=f'{y}-11-{3+i:02d}',label=l,raw=l,amount=a,category=c) for i,(l,a,c) in enumerate(L)]
        plan=[dict(id='g1',name='Courses',category='Courses',kind='courante',amount=300),dict(id='g2',name='Restos',category='Restaurants',kind='courante',amount=120)]
        pg.evaluate("([y,ops,plan])=>{const k='fin-tracker-v2',d=JSON.parse(localStorage.getItem(k)),s=d.years[y];s.realOps=ops;s.budgetExpenses.push(...plan);localStorage.setItem(k,JSON.stringify(d));localStorage.setItem('noobtrack-budget-dessin-releve','\"compare\"')}",[y,ops,plan])
        pg.reload(); pg.get_by_role('button',name='Budget').first.click()
        hero=pg.get_by_role('region',name='Budget du mois'); pick=hero.get_by_role('group',name='Montrer dans l’anneau'); pick.wait_for(); t=lambda: ' '.join(norm(hero.inner_text()).split())
        res['anneau dès l’ouverture, plus de « Comparé »']=hero.get_by_role('radio',name='Anneau').is_checked() and 'Comparé' not in t() and '3 000 € de revenus reçus' in t()
        chip=lambda n: pick.get_by_role('checkbox',name=n); shot=lambda n: pg.screenshot(path=f'{OUT}/simple_{n}.png')
        res['tout coché au départ']=all(chip(n).is_checked() for n in ['Fixes','Courantes','Épargne','Reste'])
        pg.wait_for_timeout(300); shot('tout')
        chip('Reste').click(); chip('Épargne').click(); hero.get_by_text('40 % des revenus').wait_for()
        res['fixes et courantes : deux blocs']='Dépenses fixes 600 €50 %' in t() and 'Dépenses courantes 600 €50 %' in t(); pg.wait_for_timeout(300); shot('fixes-courantes')
        chip('Courantes').click(); hero.get_by_text('20 % des revenus').wait_for()
        res['fixes seules : une part par catégorie']='Loyer 500 €83 %' in t() and 'Énergie 100 €17 %' in t()
        chip('Courantes').click(); chip('Fixes').click(); hero.get_by_text('2 autres',exact=False).last.wait_for()
        res['courantes : les plus petites ensemble']='2 autres 35 €6 %' in t() and 'Beauté' not in t(); pg.wait_for_timeout(300); shot('courantes')
        pg.reload(); pg.get_by_role('button',name='Budget').first.click(); pick.wait_for(); res['choix gardé']=chip('Courantes').is_checked() and not chip('Fixes').is_checked()
        chip('Épargne').click(); chip('Courantes').click(); res['épargne vide : dit en clair']='rien ce mois-ci' in t()
        chip('Épargne').click(); res['plus rien de coché : tout revient']=chip('Fixes').is_checked() and '3 000 € de revenus reçus' in t()
        hero.get_by_role('radio',name='Flux').click(); res['flux : pas de cases']=pick.count()==0
        hero.get_by_role('radio',name='Anneau').click(); pg.set_viewport_size({'width':985,'height':900}); pg.wait_for_timeout(400); shot('petit'); pg.set_viewport_size({'width':1440,'height':900})
        rows=norm(pg.get_by_role('group',name='Dépenses par catégorie').inner_text()); main=norm(pg.inner_text('main'))
        res['dépenses : réel et prévu']='210,00 € sur 300 € prévus' in rows and '+20 €140,00 € sur 120 € prévus' in rows and '1 200,00 €' in main
        res['plus d’objectif ni de budget type']='bjectif' not in main and 'budget type' not in main
        pg.get_by_role('button',name='Importer le relevé du mois').click(); res['bouton : ouvre l’import']=pg.get_by_role('dialog').get_by_label('Relevé PDF').count()==1
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
