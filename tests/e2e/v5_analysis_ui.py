import re
import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, show_all_dash
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); res={}; errs=[]
today=datetime.date.today(); Y=today.year
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def divs(sym):
    if sym.startswith('SGO'): return [{'date':f'{y}-06-10','amount':round(1.3+0.1*(y-Y+10),2)} for y in range(Y-10,Y+1)]
    if sym.startswith('VIE'): return [{'date':f'{y}-05-12','amount':a} for y,a in zip(range(Y-6,Y+1),[1.0,1.0,0.5,1.0,1.12,1.25,1.4])]
    if sym.startswith('BESI'): return [{'date':f'{y}-{m}-01','amount':1.1} for y in range(Y-3,Y+1) for m in ('04','10')]
    return []
def dividends(route):
    b=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'results':{t:{'currency':'EUR','dividends':[d for d in divs(t) if d['date']<=today.isoformat()]} for t in b.get('tickers',[])}}))
def quotes(route):
    b=json.loads(route.request.post_data or '{}')
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'quotes':[{'ticker':t,'price':100,'changePercent':(-2.5 if t.startswith('SGO') else 0.4),'marketTime':datetime.datetime.now(datetime.timezone.utc).isoformat(),'currency':'EUR','resolvedSymbol':t} for t in b.get('tickers',[])]}))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/dividends',dividends); pg.route('**/api/stock-quotes',quotes); pg.route('**/api/marche',lambda r: r.fulfill(status=200,content_type='application/json',body='{"indices":[]}')); pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}')); pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    seed(pg)
    # Refonte : projection dans la vue de tous les comptes, dividendes à venir dans l’onglet Dividendes, variation du jour dans la vue du PEA
    pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(700); pg.get_by_role('tab',name='Dividendes',exact=True).click(); pg.wait_for_timeout(1500)
    cal=pg.get_by_role('region',name='Tes dividendes des 12 prochains mois'); ct=norm(cal.inner_text())
    res['dividendes à venir : tuiles']='par mois en moyenne' in ct and 'Prochain détachement' in ct
    cal.screenshot(path=os.path.join(OUT,'analyse_calendrier.png'))
    pr=pg.get_by_role('region',name='Combien tes dividendes peuvent te rapporter par mois ?'); pr.get_by_role('button').first.click(); pg.wait_for_timeout(500); pr.scroll_into_view_if_needed(); pt=norm(pr.inner_text())
    # 1.9.1 : « Combien tes dividendes peuvent te rapporter par mois ? »
    res['projection : trois rendements']=all(x in pt for x in ('Prudent','Moyen','Favorable','par an'))
    def far(n): pr.get_by_label('Nombre d’années').fill(str(n)); pg.wait_for_timeout(200)
    def box(): return norm(pr.locator('div.rounded-xl',has_text='tes dividendes te rapporteraient').first.inner_text())
    def euros(): return [int(re.sub(r'\D','',x)) for x in re.findall(r'\n([\d ]+) €(?=\n)',box())]
    pr.get_by_label('Montant ajouté chaque mois').fill('100'); far(10)
    res['projection : 100 € par mois → 12 000 € ajoutés en 10 ans']='12 000 €' in box()
    v=euros(); res['projection : favorable > moyen > prudent']=len(v)==3 and v[0]>v[1]>v[2]
    pr.get_by_label('Montant ajouté chaque mois').fill('250'); pg.wait_for_timeout(300)
    res['projection : montant libre 250 € → 30 000 € ajoutés']='30 000 €' in box()
    pr.get_by_role('button',name='Détail par titre ›').click(); pg.wait_for_timeout(200)
    res['projection : détail par titre avec total']='Total' in norm(pr.inner_text()) and pr.locator('table tbody tr').count()>=2
    pr.get_by_role('button',name=re.compile('^Ce sont des hypothèses')).click(); pg.wait_for_timeout(200)
    far(30); before=box(); pr.get_by_role('switch').click(); pg.wait_for_timeout(200)
    res['projection : réinvestir non change le résultat']='Réinvestir les dividendes : non' in pr.inner_text() and box()!=before
    pg.evaluate("localStorage.removeItem('projection-dividendes-v2')")
    pr.screenshot(path=os.path.join(OUT,'analyse_projection.png'))
    pg.get_by_role('tab',name='Mes comptes').click(); pg.wait_for_timeout(400)
    pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(1500)
    t=norm(pg.inner_text('main'))
    res['lignes : variation du jour sous le cours']='−2,50 %' in t and '+0,40 %' in t
    res['lignes : total du jour']='Aujourd’hui' in t
    res['compte : dividendes à venir et MSCI World seulement dans les onglets']='12 prochains mois' not in t and 'MSCI World +' not in t and 'MSCI World −' not in t and 'attendus sur 12 mois' in t
    # Mes titres : une carte par ligne avec 3 verdicts
    pg.get_by_role('button',name='Mes titres').first.click(); pg.wait_for_timeout(2500)
    t=norm(pg.inner_text('main'))
    res['page Mes titres']='Tes titres' in t and 'À regarder aujourd’hui' in t
    card=lambda n: pg.locator('div.group',has=pg.locator(f'button[title^="Ouvrir la fiche de {n}"]')).first
    res['carte : Saint-Gobain régulier']='Régulier' in norm(card('Saint-Gobain').inner_text())
    res['carte : Veolia a baissé']=card('Veolia').locator('[title*="baissé en"]').count()>0
    etf=norm(card('Amundi MSCI World').inner_text()); res['carte : ETF, rien de vide']='· ETF' in etf and 'Entreprise' not in etf and 'Dividende' not in etf
    pg.get_by_role('region',name='Tes titres').screenshot(path=os.path.join(OUT,'analyse_titres.png'))
    # Fiche
    pg.locator('button[title^="Ouvrir la fiche de Saint-Gobain"]').first.click(); pg.wait_for_timeout(400)
    res['fiche : s’ouvre sur Cours (1.6.0)']=pg.get_by_role('tab',name='Cours').get_attribute('aria-selected')=='true'
    w0=pg.get_by_role('dialog').bounding_box()['width']
    pg.get_by_role('tab',name='Dividende').click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog'); dt=norm(d.inner_text())
    res['fiche : Dividende dans la même fenêtre (1.6.1)']=d.count()==1 and abs(d.bounding_box()['width']-w0)<1 and pg.get_by_role('tab',name='Cours').is_visible()
    res['fiche : rendements']='Rendement au cours' in dt and 'Sur ton prix d’achat' in dt and 'Rendement total' in dt
    res['fiche : PEA sans impôt']='PEA' in dt
    d.get_by_label('Taux de distribution en %').fill('120'); pg.wait_for_timeout(200)
    res['fiche : taux saisi → alerte']='Verse plus que son bénéfice' in d.inner_text()
    d.screenshot(path=os.path.join(OUT,'analyse_fiche.png'))
    d.get_by_role('button',name='Terminé').click(); pg.wait_for_timeout(300)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][str(st['currentYear'])]
    res['fiche : taux enregistré']=any(h.get('payoutRatio')==120 for h in s['holdings'])
    # Projection 3 scénarios (carte affichée depuis « Personnaliser » depuis 1.9.0)
    show_all_dash(pg)
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(800)
    res['projection : livrets à leur taux']='tes livrets à 1,7 %' in norm(pg.inner_text('main'))
    pg.get_by_role('radio',name='3 scénarios').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['scénarios : 3 cartes']='Prudent' in t and 'Moyen' in t and 'Favorable' in t
    pg.get_by_role('button',name='modifier').click(); pg.get_by_placeholder('—').first.fill('37'); pg.wait_for_timeout(100)
    pg.get_by_placeholder('60').fill('54'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['scénarios : jusqu’à 54 ans (17 ans)']='jusqu’à 54 ans (17 ans)' in t
    pg.get_by_role('heading',name='Projection',exact=True).scroll_into_view_if_needed(); pg.evaluate("document.getElementById('main-scroll').scrollBy(0,-30)"); pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(OUT,'projection_scenarios.png'))
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    if errs: print(errs)
    b.close()
