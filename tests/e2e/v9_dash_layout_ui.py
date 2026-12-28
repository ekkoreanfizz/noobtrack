# Vue d'ensemble 1.9.0 : bandeau, montants, « Ta journée » et « À venir et à faire » fixes ; les autres cartes masquées au départ, dans « Personnaliser ». Données fictives.
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}
def order(pg): return pg.evaluate("""()=>[...document.querySelectorAll('#main-scroll h2, #main-scroll h3')].map(h=>h.textContent.trim()).filter(t=>['Ta journée','Projection','Secteurs','Principales lignes','Évolution du patrimoine'].some(x=>t.startsWith(x)))""")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    seed(pg); pg.reload(); pg.wait_for_timeout(2000)
    o0=order(pg); res['par défaut : seulement la journée']=[x.split(' ')[0] for x in o0]==['Ta']
    res['bandeau patrimoine']=pg.get_by_role('region',name='Patrimoine net').count()==1
    res['pas de rappel de cartes masquées par défaut']=pg.get_by_text('masquée').count()==0
    pg.get_by_role('button',name='Personnaliser').click(); pg.wait_for_timeout(300)
    for n in ['Secteurs · Pays','Projection','Évolution détaillée']: pg.get_by_role('switch',name='Afficher '+n).click(); pg.wait_for_timeout(150)
    pg.get_by_role('button',name='Déplacer Évolution détaillée').focus()
    for _ in range(6): pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(100)
    pg.get_by_role('button',name='Terminer').first.click(); pg.wait_for_timeout(300)
    o1=order(pg); res['cartes ajoutées']=any(x.startswith('Secteurs') for x in o1) and any(x.startswith('Projection') for x in o1)
    res['Évolution en dernier']=o1[-1].startswith('Évolution')
    pg.reload(); pg.wait_for_timeout(2000)
    res['gardé après relance']=order(pg)==o1
    pg.get_by_role('button',name='Personnaliser').first.click(); pg.get_by_role('button',name='Ordre d’origine').click(); pg.get_by_role('button',name='Terminer').first.click(); pg.wait_for_timeout(300)
    res['ordre d’origine = essentiel']=order(pg)==o0
    # ancien réglage (1.6.0) : migré une fois
    pg.evaluate("localStorage.setItem('noobtrack-dashboard-layout',JSON.stringify({order:['marche','todo','top'],hidden:['allocation'],v:160}))"); pg.reload(); pg.wait_for_timeout(1500)
    res['migration 1.9.0']=[x.split(' ')[0] for x in order(pg)]==['Ta']
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    print('erreurs',errs); b.close()
