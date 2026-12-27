# 1.9.23 : Marché en onglets, recherche en haut de Mes titres, courbe sous la retraite, Composition et Frais repliés. Données fictives.
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, page_marche
from playwright.sync_api import sync_playwright
res={}; errs=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: r.fulfill(status=200,content_type='application/json',body='{}'))
    seed(pg)
    # Une disposition d'avant, où Composition et Frais étaient masquées d'office et Pays masqué par choix
    pg.evaluate("""()=>{localStorage.removeItem('noobtrack-invest-layout-1923');localStorage.setItem('noobtrack-invest-layout-190','1');
      localStorage.setItem('noobtrack-invest-layout',JSON.stringify({order:[],hidden:['composition','couts','frais','pays','realise']}))}"""); pg.reload(); pg.wait_for_timeout(1200)
    menu=lambda n: (pg.locator('aside nav button').filter(has=pg.locator(f'span:text-is("{n}")')).click(), pg.wait_for_timeout(900))
    noms=[x.split('\n')[0] for x in pg.locator('aside nav button:not([aria-pressed])').all_inner_texts()]
    res['menu : 15 entrées et Réglages']=len(noms)==15 and 'Marché' in noms and not {'Agenda','Marché de la semaine','Analyser un titre'}&set(noms)
    onglet=lambda: pg.get_by_role('tablist',name='Marché').get_by_role('tab',selected=True).inner_text()
    menu('Marché'); res['marché : Jour la première fois']=onglet()=='Jour'
    for o in ('Semaine','Agenda'):
        page_marche(pg,o); pg.wait_for_timeout(700); res[f'marché : {o}']=onglet()==o and pg.locator('aside [aria-current=page]').inner_text()=='Marché'
    menu('Budget'); menu('Marché'); res['marché : dernier onglet rouvert']=onglet()=='Agenda'
    menu('Mes titres'); s=pg.get_by_role('region',name='Chercher un titre'); res['mes titres : recherche en haut']=s.get_by_role('combobox').count()==1 and pg.get_by_role('region',name='Ma watchlist').count()==1
    menu('Investissements'); t=norm(pg.inner_text('main'))
    c=pg.get_by_role('button',name='Composition',exact=True); f=pg.get_by_role('button',name='Frais',exact=True)
    res['repliées, de retour, avec leur résumé']=c.get_attribute('aria-expanded')=='false' and f.get_attribute('aria-expanded')=='false' and 'Liquidités' in t and 'Courtage, taxe et gestion' in t
    res['masqué par choix : reste masqué']=pg.get_by_role('region',name='Pays').count()==0
    f.click(); pg.wait_for_timeout(300); res['Voir ouvre le détail']='Courtage + TTF' in norm(pg.inner_text('main'))
    pg.reload(); pg.wait_for_timeout(1200); menu('Investissements'); res['ouverture retenue']=f.get_attribute('aria-expanded')=='true' and c.get_attribute('aria-expanded')=='false'
    menu('Avenir'); res['avenir : deux onglets, courbe dans Retraite']=pg.get_by_role('tab').all_inner_texts()==['Retraite','Transmission'] and pg.get_by_role('heading',name='Ton épargne retraite, année par année').count()==1
    res['aucune erreur']=not errs
for k,v in res.items(): print('OK' if v else 'KO',k)
print(errs)
