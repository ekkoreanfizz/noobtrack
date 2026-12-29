# « Son bilan » (fiche › Entreprise) : la carte, l'attente d'un bilan plus récent, la panne. Chiffres fictifs. Captures : CAPTURES=dossier.
import json,sys,os,glob; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
CHROME=next((p for p in ['/usr/bin/google-chrome',*glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome')] if os.path.exists(p)),None)
C=os.environ.get('CAPTURES'); res={}; errs=[]; asked=[]; now={}
def js(r,b,s=200): r.fulfill(status=s,content_type='application/json',body=json.dumps(b))
M=1e6
S=dict(end='2026-06-30',currency='EUR',source='rapport',url='https://exemple.fr/rapport.pdf',total=1000*M,equity=400*M,minority=100*M,currentAssets=600*M,cash=100*M,inventory=200*M,receivables=250*M,property=150*M,goodwill=120*M,intangibles=30*M,currentLiabilities=300*M,payables=180*M,debtShort=50*M,debtLong=150*M,shares=10*M)
FULL=dict(sheet=S,values=dict(book=40,tangible=25,graham=-5,currency='EUR'),years=[dict(end='2024-12-31',book=30),dict(end='2025-12-31',book=36)],toEur=1)
def bilan(r): asked.append(json.loads(r.request.post_data)); js(r,now['b'],now.get('s',200))
with sync_playwright() as p:
    br=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    pg.route('**/api/**',lambda r: js(r,{})); pg.route('**/api/bilan',bilan)
    pg.route('**/api/scores',lambda r: js(r,{'v':1,'date':'2026-12-24','phrases':['Solide.'],'titres':[['SGO.PA','Saint-Gobain','France','Industrie',61,70,40,72,55,64,0,[1],[],[],[]]]}))
    pg.route('**/api/isin',lambda r: js(r,{'results':{'SGO.PA':{'isin':'FR0000125007','name':'Saint-Gobain'}}}))
    pg.route('**/api/stock-quotes',lambda r: js(r,{'quotes':[{'ticker':t,'price':50,'currency':'EUR','resolvedSymbol':t} for t in (json.loads(r.request.post_data).get('tickers') or [])+(json.loads(r.request.post_data).get('nativeTickers') or [])]}))
    seed(pg)
    def open_sheet(b,s=200):
        now.update(b=b,s=s); pg.reload()
        pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Mes titres")')).click()
        pg.get_by_role('tab',name='Entreprises notées').click(); f=pg.get_by_role('region',name='Entreprises notées')
        f.get_by_role('listitem').first.get_by_role('button').click()
        pg.get_by_role('tablist',name='La fiche').get_by_role('tab',name='Entreprise').click()
    card=pg.get_by_role('region',name='Son bilan')
    open_sheet(FULL); card.wait_for(); t=card.inner_text().replace('\xa0',' ')
    res['le symbole et l’ISIN sont envoyés']=asked[-1]=={'symbol':'SGO.PA','isin':'FR0000125007'}
    res['le jour des comptes, et le rapport en lien']='30 juin 2026' in t and card.get_by_role('link',name='rapport officiel').get_attribute('href')==S['url']
    res['possède et finance']=all(x in t for x in ('Stocks','200 M€','Goodwill','Son propre argent','500 M€','À payer plus tard'))
    res['trois valeurs face au cours']=all(x in t for x in ('40,00 €','cours 25 % au-dessus','25,00 €','cours 100 % au-dessus','Sous zéro','cours 50,00 €'))
    res['les années, puis le semestre']=all(x in t for x in ('2024','2025','juin 2026'))
    res['pas de débordement']=not pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1")
    if C: card.screenshot(path=f'{C}/bilan.png')
    open_sheet({**FULL,'values':None}); card.wait_for(); res['sans nombre d’actions : dit']='nombre d’actions' in card.inner_text() and 'Graham' not in card.inner_text()
    open_sheet({'none':'attente','since':'2026-12-01'}); w=pg.get_by_text('de nouveaux comptes sont parus le 1er décembre 2026'); w.wait_for(); res['bilan dépassé : caché et dit']=card.count()==0
    open_sheet({'error':'pas de réponse'},502); b=pg.get_by_text('Son bilan n’a pas pu être lu'); b.wait_for(); now.update(b=FULL,s=200); b.get_by_role('button',name='Réessayer').click(); card.wait_for(); res['panne : dite, réessayer marche']=True
    open_sheet({'none':'pays'}); pg.get_by_role('button',name='Terminé').wait_for(); pg.wait_for_timeout(500); res['autre pays : rien']=card.count()==0 and pg.get_by_text('Lecture de son dernier bilan').count()==0
    res['aucune erreur']=not errs
    br.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
if errs: print(errs)
