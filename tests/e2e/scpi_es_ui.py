"""SCPI trouvée par son nom et valeur de part saisie ; épargne salariale : fonds par ISIN, frais de tenue de compte. LIVE=1 : vrai Yahoo."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]; asked=[]
LIVE=os.environ.get('LIVE')
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
def ans(r,o): r.fulfill(status=200,content_type='application/json',body=json.dumps(o))
def search(r):
    q=json.loads(r.request.post_data)['q']
    ans(r,{'results':[{'symbol':'0P00008W4B.F','name':'Pacteo Actions France','exchange':'Frankfurt','type':'Fonds'}] if q=='QS0009083344' else []})
def scpi(r): ans(r,{'prices':[{'name':'Iroko Zen','price':204.5,'read':'2026-12-21','source':'https://www.iroko.eu/'},{'name':'Immorente','price':310,'read':'2026-12-21','source':'https://www.sofidy.com/'}]})
def quotes(r):
    b=json.loads(r.request.post_data or '{}'); t=(b.get('tickers') or [])+(b.get('isins') or []); asked.extend(t)
    ans(r,{'quotes':[{'ticker':x,'price':40 if x.startswith('0P') else 100,'currency':'EUR','name':None,'marketTime':'2026-12-22T20:00:00.000Z'} for x in t]})
def state(pg): d=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); return d['years'][str(d['currentYear'])]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    if not LIVE: pg.route('**/api/search',search); pg.route('**/api/stock-quotes',quotes)
    pg.route('**/api/scpi',scpi)
    y=seed(pg)
    full=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=full['years'][y]
    s['brokerEnvelopes'].append({'id':'av1','name':'Linxea Spirit 2','kind':'Assurance Vie','cash':5000,'contract':{'presetId':'linxea-spirit-2','mode':'libre','fees':{'entryPct':0,'mgmtUcPct':.5,'mgmtEuroPct':2,'pilotPct':0,'tradePct':.06}}})
    s['employeePlans']=[{'id':'pee','name':'PEE Groupe','kind':'PEE','manager':'Amundi','balance':1000,'available':400,'balanceDate':f'{y}-06-30'}]; s['employeeMoves']=[]
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(full)); pg.reload(); pg.wait_for_timeout(1000)
    # ── SCPI dans l'assurance vie
    pg.get_by_role('button',name='Investissements').first.click()
    pg.get_by_role('button',name='Linxea Spirit 2').first.click()
    pg.get_by_role('button',name='Nouvel ordre').first.click()
    d=pg.get_by_role('dialog'); box=d.get_by_label('Rechercher un titre'); box.wait_for()
    for q,want in [('transition europe','Transitions Europe'),('SCPI Linxea','Accès Valeur Pierre'),('coeur de regions','Cœur de Régions'),('iroko zen','Iroko Zen')]:
        box.fill(q); o=d.get_by_role('option').filter(has_text=want).first
        o.wait_for(timeout=8000); res[f'« {q} » : {want} proposée']=True
    pg.wait_for_timeout(700); pg.screenshot(path=f'{OUT}/scpi_recherche.png')
    box.fill('Ma SCPI Inconnue'); own=d.get_by_role('button',name='Ajouter la SCPI « Ma SCPI Inconnue »'); own.wait_for(timeout=8000); res['absente de la liste : ajout à la main']=True
    pg.screenshot(path=f'{OUT}/scpi_inconnue.png')
    box.fill('iroko zen'); d.get_by_role('option').filter(has_text='Iroko Zen').first.click()
    d.get_by_label('Quantité').fill('10'); d.get_by_label('Prix payé par part').fill('204'); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/scpi_rempli.png'); res['prix officiel déjà rempli']=d.get_by_label('Valeur d’une part aujourd’hui').input_value().replace(',','.')=='204.5' and 'lu le 21/12/2026' in norm(d.inner_text())
    d.get_by_label('Valeur d’une part aujourd’hui').fill('205'); pg.wait_for_timeout(900)
    t=norm(d.inner_text()); res['frais 0 €, pas de TTF à vérifier']='Taxe d’achat pas calculée' not in t and 'TTF' not in t and '2 040,00 €' in t
    pg.screenshot(path=f'{OUT}/scpi_ordre.png')
    d.get_by_role('button',name='Enregistrer l’achat').click(); d.wait_for(state='detached')
    h=next(x for x in state(pg)['holdings'] if x['name']=='Iroko Zen')
    res['ligne SCPI : valeur du jour gardée, immobilier']=(h['type'],h['price'],h['manualPrice'],h['exposure']['sectors'])==('SCPI',205,205,{'Immobilier':100})
    res['valeur tapée : gardée telle quelle']=h.get('ownUnit') is True
    t=norm(pg.inner_text('main')); res['2 050 € dans le compte']='2 050' in t
    pg.reload(); pg.wait_for_timeout(2500)
    h=next(x for x in state(pg)['holdings'] if x['name']=='Iroko Zen'); res['relue au démarrage : valeur gardée, jamais demandée en Bourse']=h['price']==205 and not any('SCPI' in a for a in asked)
    pg.get_by_role('button',name='Investissements').first.click(); pg.get_by_role('button',name='Linxea Spirit 2').first.click(); pg.wait_for_timeout(700)
    t=norm(pg.inner_text('main')); res['barre du compte : SCPI, pas ETF']='SCPI 41 %' in t and 'ETF 41 %' not in t
    res['rien à compléter pour une SCPI']='à compléter' not in t
    pg.screenshot(path=f'{OUT}/scpi_compte.png')
    pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(1500); pg.screenshot(path=f'{OUT}/scpi_mes_titres.png'); res['pas dans Mes titres (aucun cours à analyser)']='Iroko Zen' not in pg.inner_text('main')
    pg.get_by_role('button',name='Investissements').first.click(); pg.get_by_role('button',name='Linxea Spirit 2').first.click(); pg.wait_for_timeout(700)
    pg.get_by_role('row').filter(has_text='Iroko Zen').click(); d=pg.get_by_role('dialog'); d.get_by_label('Valeur d’une part (€)').wait_for(); res['clic sur la ligne : valeur de la part']=True
    d.get_by_role('button',name='Annuler').click(); d.wait_for(state='detached')
    more=pg.get_by_role('button',name='Plus d’actions').last; more.click(); pg.screenshot(path=f'{OUT}/scpi_menu.png')
    pg.get_by_role('menuitem',name='Modifier').first.click(); d=pg.get_by_role('dialog'); f=d.get_by_label('Valeur d’une part (€)'); f.wait_for(); f.fill('207,5'); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/scpi_valeur.png'); d.get_by_role('button',name='Enregistrer').click(); d.wait_for(state='detached')
    h=next(x for x in state(pg)['holdings'] if x['name']=='Iroko Zen'); res['valeur de la part mise à jour']=h['price']==207.5==h['manualPrice']
    # Le prix officiel repris, puis relu au démarrage quand il change
    more=pg.get_by_role('button',name='Plus d’actions').last; more.click(); pg.get_by_role('menuitem',name='Modifier').first.click(); d=pg.get_by_role('dialog'); d.get_by_role('button',name='Le reprendre').click(); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/scpi_officiel.png')
    d.get_by_role('button',name='Enregistrer').click(); d.wait_for(state='detached'); h=next(x for x in state(pg)['holdings'] if x['name']=='Iroko Zen'); res['prix officiel repris']=h['price']==204.5 and not h.get('ownUnit')
    pg.get_by_text('prix de retrait',exact=True).wait_for(); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/scpi_ligne.png'); res['« prix de retrait » sous la valeur']=True
    full=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    for x in full['years'][y]['holdings']:
        if x['name']=='Iroko Zen': x['price']=x['manualPrice']=201
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(full)); pg.reload(); pg.wait_for_timeout(2500)
    h=next(x for x in state(pg)['holdings'] if x['name']=='Iroko Zen'); res['nouveau prix officiel : ligne mise à jour toute seule']=h['price']==204.5==h['manualPrice']
    # ── Épargne salariale : fonds par ISIN
    pg.get_by_role('button',name='Épargne salariale').first.click(); pg.get_by_text('Tes fonds ne sont pas détaillés').click()
    d=pg.get_by_role('dialog'); d.get_by_label('Chercher un fonds').fill('QS0009083344'); d.get_by_role('option').first.wait_for(timeout=9000); pg.screenshot(path=f'{OUT}/es_recherche.png'); d.get_by_role('option').first.click()
    d.get_by_text('Valeur du').first.wait_for(timeout=9000); val=d.get_by_label('Valeur d’une part').first.input_value()
    res['fonds trouvé : nom et valeur remplis']=d.get_by_label('Nom du fonds').first.input_value()=='Pacteo Actions France' and float(val.replace(',','.'))>0
    d.get_by_label('Nombre de parts').first.fill('30')
    d.get_by_role('button',name='+ Ajouter un fonds à la main').click(); d.get_by_label('Code du fonds').nth(1).fill('QS0009999990' if not LIVE else 'QS0009200823'); d.get_by_text('Fonds pas trouvé avec ce code').wait_for(timeout=9000); res['code inconnu : dit clairement']=True
    pg.screenshot(path=f'{OUT}/es_fonds.png')
    d.get_by_role('button',name='Retirer ce fonds').nth(1).click(); d.get_by_role('button',name='Enregistrer').click(); d.wait_for(state='detached')
    pl=state(pg)['employeePlans'][0]; res['solde = parts × valeur']=abs(pl['balance']-30*pl['funds'][0]['unitValue'])<.01 and pl['funds'][0]['code']=='QS0009083344'
    # ── Frais de tenue de compte
    pg.get_by_role('button',name='Plus d’actions pour PEE Groupe').click(); pg.get_by_role('menuitem',name='Modifier le plan').click(); d=pg.get_by_role('dialog')
    res['solde par fonds : pas modifiable ici']=d.get_by_label('Solde du relevé (€)').is_disabled()
    d.get_by_label('Frais de tenue de compte par an').fill('24'); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/es_plan.png'); d.get_by_role('button',name='Enregistrer').click(); d.wait_for(state='detached')
    pl=state(pg)['employeePlans'][0]; before=pl['balance']; res['modifier le plan garde les fonds']=len(pl.get('funds',[]))==1 and pl['yearlyFee']==24
    pg.get_by_role('button',name='Verser',exact=True).click(); d=pg.get_by_role('dialog'); d.get_by_label('Type').select_option('frais'); res['montant proposé']=d.get_by_label('Montant').input_value()=='24'
    pg.screenshot(path=f'{OUT}/es_mouvement.png'); d.get_by_role('button',name='Enregistrer').click(); d.wait_for(state='detached')
    pl=state(pg)['employeePlans'][0]; res['frais retirés du solde']=abs(pl['balance']-(before-24))<.01
    pg.get_by_role('button',name='Mouvements et années').click(); pg.wait_for_timeout(600); t=norm(pg.inner_text('main')); res['frais montrés']='24,00 € par an' in t and '24,00 € prélevés' in t and '−24,00 €' in t
    pg.screenshot(path=f'{OUT}/es_page.png',full_page=True)
    pg.get_by_role('button',name='Plus d’actions sur ce mouvement').first.click(); pg.get_by_role('menuitem',name='Supprimer le mouvement').click(); pg.wait_for_timeout(400)
    pl=state(pg)['employeePlans'][0]; res['frais supprimés : solde et parts rendus']=abs(pl['balance']-before)<.02 and abs(pl['funds'][0]['units']-30)<.001
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs); b.close()
