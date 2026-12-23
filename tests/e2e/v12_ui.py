# 1.6.2 : « Personnaliser » sur Investissements et Actualité du marché (masquer, déplacer, ordre d'origine). Données fictives.
import json, os
from playwright.sync_api import sync_playwright
from seed import seed
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'v11_ui.py')).read()
exec(src.split('with sync_playwright() as p:')[0])
def heads(pg): return [h.strip() for h in pg.locator('main h2').all_inner_texts()]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000},device_scale_factor=2); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/stock-quotes',quotes); pg.route('**/api/marche',marche); pg.route('**/api/historique',historique)
    pg.route('**/api/flux',lambda r: r.fulfill(status=200,content_type='application/json',body='{"items":[]}'))
    pg.route('**/api/actus',lambda r: r.fulfill(status=200,content_type='application/json',body='{"news":{}}'))
    pg.route('**/api/dividends',lambda r: r.fulfill(status=200,content_type='application/json',body='{"results":{}}'))
    pg.route('**/api/justetf**',lambda r: r.fulfill(status=404,body=''))
    try:
        seed(pg); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2500)
        h0=heads(pg)
        res['investissements : disposition inchangée hors mode']='Frais réels 2026' in ' '.join(h0) and pg.get_by_role('button',name='Masquer Frais réels').count()==0
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(400)
        res['mode : boutons sur chaque carte']=all(pg.get_by_role('button',name=f'Masquer {x}').count()==1 for x in ['En bref','Secteurs','Pays','Frais réels','Évolution','Historique','Versements programmés'])
        pg.screenshot(path=f'{OUT}/v12_personnaliser.png')
        pg.get_by_role('button',name='Masquer Frais réels').click(); pg.wait_for_timeout(300)
        res['masquer : carte partie']='Frais réels 2026' not in ' '.join(heads(pg))
        res['masquer : remise en un clic proposée']=pg.get_by_role('button',name='Frais réels').count()==1
        pg.get_by_role('button',name='Monter Historique').click(); pg.wait_for_timeout(300)
        h=heads(pg); hi=[i for i,x in enumerate(h) if x.startswith('Historique')]; vi=[i for i,x in enumerate(h) if x.startswith('Versements programmés')]
        res['déplacer : Historique au-dessus des versements']=bool(hi and vi and hi[0]<vi[0])
        pg.get_by_role('button',name='Terminer').last.click(); pg.wait_for_timeout(300)
        t=norm(pg.inner_text('main'))
        res['hors mode : rappel des cartes masquées']='1 carte masquée (Frais réels)' in t
        pg.reload(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2500)
        res['gardé après rechargement']='Frais réels 2026' not in ' '.join(heads(pg)) and 'Lignes du PEA' in ' '.join(heads(pg))
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(300)
        pg.get_by_role('button',name='Ordre d’origine').click(); pg.wait_for_timeout(300)
        h=heads(pg); hi=[i for i,x in enumerate(h) if x.startswith('Historique')]; vi=[i for i,x in enumerate(h) if x.startswith('Versements programmés')]
        res['ordre d’origine : tout revient']='Frais réels 2026' in ' '.join(h) and bool(hi and vi and vi[0]<hi[0])
        pg.get_by_role('button',name='Terminer').last.click()
        pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(2500)  # 1.7.1 : onglet Semaine
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(300)
        pg.get_by_role('button',name='Masquer La semaine').click(); pg.wait_for_timeout(300)
        res['marché : La semaine masquée']=pg.get_by_role('region',name='La semaine').count()==0 and pg.get_by_role('region',name='Où va l’argent en ce moment').count()==1
        for _ in range(2): pg.get_by_role('button',name='Monter Mes lectures').click(); pg.wait_for_timeout(300)  # 1.7.0 : la carte du mardi est entre les deux
        h=heads(pg); res['marché : lectures avant la vidéo']=h.index('Mes lectures')<h.index('La vidéo du vendredi')
        pg.get_by_role('button',name='Terminer').last.click(); pg.wait_for_timeout(300)
        res['marché : rappel']='1 carte masquée (La semaine)' in norm(pg.inner_text('main'))
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
