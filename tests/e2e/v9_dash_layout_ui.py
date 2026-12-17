import os,sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}
def order(pg): return pg.evaluate("""()=>[...document.querySelectorAll('#main-scroll h2, #main-scroll h3')].map(h=>h.textContent.trim()).filter(t=>['Le marché aujourd’hui','À faire','Projection','Secteurs','Principales lignes','Évolution du patrimoine'].some(x=>t.startsWith(x)))""")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    seed(pg); pg.reload(); pg.wait_for_timeout(2000)
    o0=order(pg); res['ordre par défaut (1.6.0) : marché, Évolution, À faire']=o0[0].startswith('Le marché') and o0[1].startswith('Évolution') and o0[2].startswith('À faire')
    pg.get_by_role('button',name='Personnaliser').click(); pg.wait_for_timeout(300)
    for _ in range(6):
        btn=pg.get_by_role('button',name='Descendre Évolution du patrimoine')
        if btn.is_disabled(): break
        btn.click(); pg.wait_for_timeout(100)
    pg.get_by_role('button',name='Masquer Secteurs · Pays').click(); pg.wait_for_timeout(300)
    res['carte masquée proposée']=pg.get_by_role('button',name='Secteurs · Pays').is_visible()
    pg.screenshot(path=f'{OUT}/v9_personnaliser.png',full_page=False)
    pg.get_by_role('button',name='Terminer').first.click(); pg.wait_for_timeout(300)
    o1=order(pg); res['Évolution en dernier']=o1[-1].startswith('Évolution')
    res['Secteurs masqués']=not any(x.startswith('Secteurs') for x in o1)
    res['rappel des cartes masquées']=pg.get_by_text('1 carte masquée').is_visible()
    pg.reload(); pg.wait_for_timeout(2000)
    res['gardé après relance']=order(pg)==o1
    pg.get_by_role('button',name='Personnaliser').first.click(); pg.get_by_role('button',name='Secteurs · Pays').click(); pg.get_by_role('button',name='Terminer').first.click(); pg.wait_for_timeout(300)
    res['carte remise']=any(x.startswith('Secteurs') for x in order(pg))
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    print('erreurs',errs); b.close()
