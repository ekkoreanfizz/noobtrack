# Notes des entreprises et actualité du soir : Marché › Jour, Mes titres › Entreprises notées, la fiche. Notes fictives, ou vrais fichiers : NOTES=dossier.
# Captures : CAPTURES=dossier.
import json,re,sys,os,glob; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, page_marche
from playwright.sync_api import sync_playwright
CHROME=next((p for p in ['/usr/bin/google-chrome',*glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome')] if os.path.exists(p)),None)
N=os.environ.get('NOTES'); C=os.environ.get('CAPTURES'); res={}; errs=[]; down={'on':False}
asked=[]
def js(r,b): r.fulfill(status=200,content_type='application/json',body=json.dumps(b))
P=['Fondamentaux solides.','Les ventes montent.','La dette est lourde.']
T=[['SGO.PA','Saint-Gobain','France','Industrie',61,70,40,72,55,64,0,[1],[2],[],[['Hausse après les ventes.','Journal','https://exemple.fr/a']],['2026-12-25','Des vitres.',[['Un plus.','Journal','https://exemple.fr/a']],[['Un moins.','Journal','https://exemple.fr/a']],['2027-02-18','Ses résultats.']]],['ACME','Acme','États-Unis','Technologie',88,90,80,95,85,70,0,[1],[],[],[]]]
T+=[[f'T{i}',f'Société {i}','Japon','Finance',50-i,50,50,50,50,50,0,[],[],[],[]] for i in range(40)]
S=json.load(open(N+'/scores.json')) if N else {'v':1,'date':'2026-12-24','phrases':P,'titres':T}
A=json.load(open(N+'/actualite.json')) if N else {'v':1,'date':'2026-12-24','heure':'22 h 48','autre':{'date':'2026-12-24','heure':'9 h 53','titre':'Titre du matin','resume':'Résumé.','jour':[['Nouvelle du matin','Texte.','Journal','https://exemple.fr/m']]},'titre':'Titre du jour','resume':'Résumé.','jour':[['Première nouvelle','Texte.','Journal','https://exemple.fr/b']],'fond':[['Taux','Texte.','Journal','https://exemple.fr/c']],'indices':[['CAC 40','France',1,1,0],['KOSPI','Corée du Sud',1,0,-1]]}
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    pg.route('**/api/**',lambda r: js(r,{}))
    pg.route('**/api/scores',lambda r: js(r,{'error':'x'} if down['on'] else S)); pg.route('**/api/actualite',lambda r: js(r,{'error':'x'} if down['on'] else A))
    pg.route('**/api/stock-quotes',lambda r: js(r,{'quotes':[{'ticker':t,'price':50,'currency':'EUR','resolvedSymbol':t} for t in (json.loads(r.request.post_data).get('tickers') or [])+(json.loads(r.request.post_data).get('nativeTickers') or [])]}))
    FIG=lambda i: {'end':'2025-12-31','per':[12.5,20,0][min(i,2)],'growth':4.0,'margin':8.0,'debt':1.5,'roe':10.0}
    pg.route('**/api/comparer',lambda r: js(r,{'results':{s:FIG(i) for i,s in enumerate(json.loads(r.request.post_data)['symbols'])}}))
    pg.on('request',lambda r: asked.append(json.loads(r.post_data)) if r.url.endswith('/api/stock-quotes') else None)
    seed(pg)
    def shot(n):
        if C: pg.screenshot(path=f'{C}/{n}.png',full_page=False)
    side=lambda: pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1")
    card=lambda n: pg.get_by_role('region',name=n)
    mes=lambda: (pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Mes titres")')).click(), pg.wait_for_timeout(700))
    find=lambda: (mes(), pg.get_by_role('tab',name='Entreprises notées').click(), pg.wait_for_timeout(500))
    page_marche(pg,'Jour'); pg.wait_for_timeout(900)
    a=card('L’actualité du jour'); res['actualité affichée']=A['jour'][0][0] in a.inner_text() and A['titre'] in a.inner_text()
    res['source en lien']=a.get_by_role('link').first.get_attribute('href')==A['jour'][0][3]
    a.get_by_role('button',name='Voir ce qui pèse').click(); res['fond déplié']=A['fond'][0][0] in a.inner_text()
    a.get_by_role('button',name='Masquer').click()
    if 'autre' in A:
        sw=a.get_by_role('group',name='Quelle actualité').get_by_role('button'); res['actualité : le matin puis le soir, ouverte sur le soir']=sw.count()==2 and 'matin' in sw.first.inner_text() and sw.last.get_attribute('aria-pressed')=='true'
        shot('actualite-soir'); sw.first.click(); res['actualité du matin affichée']=A['autre']['jour'][0][0] in a.inner_text() and A['autre']['heure'] in a.inner_text() and A['jour'][0][0] not in a.inner_text(); shot('actualite-matin'); sw.last.click()
    card('La tendance des indices').get_by_role('button',name='Voir').click(); pg.wait_for_timeout(400)
    res['tendances des indices']='CAC 40' in card('La tendance des indices').inner_text() and card('La tendance des indices').get_by_role('row').count()==len(A['indices'])+1
    shot('marche'); res['marché : pas de débordement']=not side()
    page_marche(pg,'Semaine'); pg.wait_for_timeout(500); res['pas dans la semaine']=card('L’actualité du jour').count()==0
    find(); f=card('Entreprises notées'); rows=lambda: f.get_by_role('listitem').count()
    res['liste']=rows()==25; shot('trouver'); res['trouver : pas de débordement']=not side()
    f.get_by_role('button',name='de plus sur').click(); res['voir plus']=rows()>25
    pg.get_by_role('region',name='Chercher un titre').get_by_role('combobox').fill('zzzz'); res['aucun résultat : dit']='Aucune entreprise notée' in f.inner_text()
    pg.get_by_role('region',name='Chercher un titre').get_by_role('combobox').fill('haffner' if N else 'saint-gobain'); res['recherche']=rows()==1
    f.get_by_role('listitem').first.get_by_role('button').click(); pg.wait_for_timeout(1500)
    res['entreprise notée : ouverte sur le graphique']=pg.get_by_role('tablist',name='La fiche').get_by_role('tab',name='Cours').get_attribute('aria-selected')=='true'
    res['cours demandé au symbole exact']=('ALHAF.PA' if N else 'SGO.PA') in (asked[-1].get('nativeTickers') or [])
    n=card('Note de l’entreprise'); res['fiche : la note et une phrase']=n.count()==1 and 'Fondamentaux solides' in n.inner_text() and 'prix' not in n.inner_text()
    tl=pg.get_by_role('tablist',name='La fiche'); res['fiche : un avis par onglet']=all(x in tl.inner_text() for x in ('Cours','Entreprise','Prix')) and (bool(N) or 'Solide' in tl.inner_text())
    e=card('Pour et contre'); res['pour et contre : pas en haut de la fiche']=e.count()==0; shot('fiche')
    n.get_by_role('button',name='Pourquoi cette note').click(); pg.wait_for_timeout(500); res['le « ? » ouvre « Entreprise »']=tl.get_by_role('tab',name='Entreprise').get_attribute('aria-selected')=='true'
    res['Entreprise : pour, contre, à surveiller']=all(t in e.inner_text() for t in ('Pour','Contre','À surveiller','Relue le 25 décembre 2026')); shot('entreprise')
    w=card('Pourquoi cette note').inner_text(); res['la note : points par partie, qui font le total']=bool(N) or ('61 sur 100' in w and sum(int(x) for x in re.findall(r'(\d+) sur (?:40|20)\b',w))==61); e.get_by_role('button',name='Comment la note est faite').click(); res['la note : ses parties']='Élan du mois' in e.inner_text() and 'Court terme' not in e.inner_text()
    e.get_by_role('button',name='Pourquoi ça bouge').click(); res['fiche : causes']='Causes probables' in e.inner_text()
    tl.get_by_role('tab',name='Concurrents').click(); k=card('Les chiffres des concurrents'); k.get_by_role('table').wait_for(); kt=k.inner_text()
    res['concurrents : phrase, chiffres et perte']=bool(N) or ('moins chère selon le PER' in kt and '12,5' in kt and 'perte' in kt and '1,5\u00a0an de cash' in kt); res['concurrents : pas de débordement']=not side(); shot('concurrents')
    pg.get_by_role('button',name='Terminé').click(); pg.wait_for_timeout(500)
    pg.set_viewport_size({'width':900,'height':900}); pg.wait_for_timeout(400); res['petite largeur : pas de débordement']=not side(); shot('trouver-900')
    pg.set_viewport_size({'width':1440,'height':1000}); down['on']=True; pg.reload(); pg.wait_for_timeout(1500); find()
    res['panne : dite, avec réessayer']='n’ont pas pu être lues' in f.inner_text()
    down['on']=False; f.get_by_role('button',name='Réessayer').click(); pg.wait_for_timeout(500); res['réessayer marche']=rows()==25
    res['aucune erreur']=not errs
    br.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
if errs: print(errs)
