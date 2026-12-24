# 1.6.2 : « Personnaliser » sur Investissements et le Marché de la semaine (masquer, déplacer, ordre d'origine). Données fictives.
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
        res['mode : boutons sur chaque carte']=all(pg.get_by_role('button',name=f'Masquer {x}').count()==1 for x in ['Secteurs','Pays','Frais réels','Dividendes reçus','Projection des dividendes'])  # refonte : l’historique et les versements sont dans des fenêtres
        pg.screenshot(path=f'{OUT}/v12_personnaliser.png')
        def order_ok(h, up):  # True si Secteurs est au-dessus de Pays (déplacé) ; False dans l’ordre d’origine
            si=[i for i,x in enumerate(h) if x.startswith('Secteurs')]; pi=[i for i,x in enumerate(h) if x.startswith('Pays')]
            return bool(si and pi and ((si[0]<pi[0])==up))
        pg.get_by_role('button',name='Masquer Projection des dividendes').click(); pg.wait_for_timeout(300)
        res['masquer : carte partie']='Combien tes dividendes peuvent te rapporter par mois ?' not in heads(pg)
        res['masquer : remise en un clic proposée']=pg.get_by_role('button',name='Projection des dividendes').count()==1
        pg.get_by_role('button',name='Monter Secteurs').click(); pg.wait_for_timeout(300)
        res['déplacer : Secteurs au-dessus de Pays']=order_ok(heads(pg),True)
        pg.get_by_role('button',name='Terminer').last.click(); pg.wait_for_timeout(300)
        res['hors mode : rappel des cartes masquées']='1 carte masquée (Projection des dividendes)' in norm(pg.inner_text('main'))
        pg.reload(); pg.wait_for_timeout(1500)
        pg.get_by_role('button',name='Investissements').first.click(); pg.wait_for_timeout(2500)
        h=heads(pg); res['gardé après rechargement']='Combien tes dividendes peuvent te rapporter par mois ?' not in h and order_ok(h,True)
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(300)
        pg.get_by_role('button',name='Ordre d’origine').click(); pg.wait_for_timeout(300)
        h=heads(pg); res['ordre d’origine : tout revient']='Combien tes dividendes peuvent te rapporter par mois ?' in h and order_ok(h,False)
        pg.get_by_role('button',name='Terminer').last.click()
        pg.get_by_role('button',name='Marché du jour').first.click(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(2500)  # 1.7.1 : onglet Semaine
        pg.get_by_role('button',name='Personnaliser').first.click(); pg.wait_for_timeout(300)
        pg.get_by_role('button',name='Masquer Tes lignes depuis lundi').click(); pg.wait_for_timeout(300)
        res['marché : Tes lignes depuis lundi masquée']=pg.get_by_role('region',name='Tes lignes depuis lundi').count()==0 and pg.get_by_role('region',name='La semaine').count()==1
        pg.get_by_role('button',name='Monter Les titres de la vidéo du vendredi').click(); pg.wait_for_timeout(300)  # 1.9.2 : vidéos et lectures dans Ressources
        h=heads(pg); res['marché : titres de la vidéo montés']=h.index('Les titres de la vidéo du vendredi')<h.index('Où est allé l’argent sur 7 jours')
        pg.get_by_role('button',name='Terminer').last.click(); pg.wait_for_timeout(300)
        res['marché : rappel']='1 carte masquée (Tes lignes depuis lundi)' in norm(pg.inner_text('main'))
    except Exception as e:
        errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
