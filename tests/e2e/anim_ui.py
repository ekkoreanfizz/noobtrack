# 1.9.24 : fenêtres qui se referment, marque des onglets qui glisse, détails dépliés, montants qui changent, chargements. Données fictives.
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(6000)
    nav=lambda n: pg.locator('aside nav button').filter(has=pg.locator(f'span:text-is("{n}")')).click()
    ghosts=lambda: pg.evaluate("document.querySelectorAll('body > [aria-hidden=true][inert]').length")
    ghost_after=lambda js: pg.evaluate("async(js)=>{(0,eval)(js);await new Promise(r=>setTimeout(r,60));return document.querySelectorAll('body > [aria-hidden=true][inert]').length}",js)
    try:
        seed(pg); pg.reload(); pg.wait_for_timeout(1500)
        nav('Investissements'); pg.get_by_role('tab',name='Performance',exact=True).wait_for(); pg.wait_for_timeout(700)
        # la marque glisse d'un onglet à l'autre
        n=pg.evaluate("""async()=>{const t=document.querySelector('[role=tablist][aria-label=Investissements]');t.querySelectorAll('[role=tab]')[1].click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const g=document.querySelector('[role=tablist][aria-label=Investissements]'),m=g.querySelector(':scope > i');return m?m.getBoundingClientRect().left-g.querySelector('[aria-selected=true]').getBoundingClientRect().left:null}""")
        res['onglet : la marque part de l’ancien']=n is not None and n<-20
        pg.wait_for_timeout(500); res['onglet : rien ne reste']=pg.locator('[role=tablist] > i').count()==0 and pg.get_by_role('tab',name='Performance',exact=True).get_attribute('aria-selected')=='true'
        pg.get_by_role('tab',name='Mes comptes').click(); pg.wait_for_timeout(600)
        # fenêtre de droite, fermée en douceur
        pg.locator('button[title="Ouvrir PEA et ses lignes"]').click(); pg.wait_for_timeout(500)  # un ordre se note dans un compte
        pg.get_by_role('button',name='+ Nouvel ordre').first.click(); pg.wait_for_timeout(500); d=pg.get_by_role('dialog',name='Nouvel ordre'); res['ordre ouvert']=d.count()==1 and ghosts()==0
        res['ordre : image qui s’efface']=ghost_after("document.querySelector('[role=dialog] [aria-label=Fermer]').click()")==1
        res['ordre : fermé pour de bon']=pg.get_by_role('dialog').count()==0
        pg.wait_for_timeout(400); res['ordre : plus d’image']=ghosts()==0
        # fenêtre du milieu, fermée par Échap
        nav('Objets de valeur'); pg.get_by_role('button',name='+ Ajouter un objet').first.click(); pg.wait_for_timeout(500)
        res['fenêtre ouverte']=pg.get_by_role('dialog').count()==1
        res['fenêtre : image qui s’efface']=ghost_after("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")==1
        pg.wait_for_timeout(400); res['fenêtre : tout est parti']=pg.get_by_role('dialog').count()==0 and ghosts()==0 and pg.evaluate("document.body.style.overflow")==''
        # détail plié et déplié
        nav('Investissements'); pg.wait_for_timeout(1200); r=pg.get_by_role('region',name='Pays',exact=True).locator('[aria-expanded]').filter(has_text='Autres').first
        if r.count():
            r.click(); pg.wait_for_timeout(60); mid=pg.evaluate("document.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.height==='0px'))"); pg.wait_for_timeout(500); res['détail : se déplie']=mid and r.get_attribute('aria-expanded')=='true'
            r.click(); pg.wait_for_timeout(500); res['détail : replié']=r.get_attribute('aria-expanded')=='false'
        # jauge d'un livret, mois du Budget
        nav('Épargne'); pg.wait_for_timeout(900); pg.get_by_label('Montant à verser ou retirer, Livret A').fill('2000')
        g=pg.evaluate("""async()=>{const b=[...document.querySelectorAll('main button')].find(x=>x.innerText==='Verser'),i=b.closest('section').querySelector('.rounded-full > div[style*=width]'),w=()=>i.getBoundingClientRect().width,a=w();b.click();await new Promise(r=>setTimeout(r,120));const m=w();await new Promise(r=>setTimeout(r,700));return [a,m,w()]}""")
        res['livret : la jauge avance']=g[0]<g[1]<g[2]
        nav('Budget'); pg.wait_for_timeout(1000)
        res['budget : le mois arrive par le côté']=pg.evaluate("""async()=>{const b=[...document.querySelectorAll('main button')].find(x=>/mois précédent/i.test(x.getAttribute('aria-label')||x.title||''));if(!b)return 'pas de bouton';b.click();await new Promise(r=>setTimeout(r,60));return document.getAnimations().some(a=>a.effect.getKeyframes?.().some(k=>/^translateX\\(-?40px/.test(k.transform||'')))}""")==True
        # montant : de l'ancien au nouveau, jamais depuis zéro
        nav('Vue d’ensemble'); pg.wait_for_timeout(1500)
        seen=pg.evaluate("""async()=>{const {createRoot}=await import('/node_modules/.vite/deps/react-dom_client.js').then(m=>m.default??m),R=await import('/node_modules/.vite/deps/react.js').then(m=>m.default??m),A=(await import('/src/components/Amount.tsx')).default;
          const d=document.createElement('div');document.body.append(d);const r=createRoot(d);r.render(R.createElement(A,{value:1000}));await new Promise(x=>setTimeout(x,120));const out=[d.innerText];r.render(R.createElement(A,{value:2000}));
          for(let i=0;i<12;i++){await new Promise(x=>setTimeout(x,60));out.push(d.innerText)}const c=d.firstChild.className;await new Promise(x=>setTimeout(x,500));const e=d.firstChild.className;r.unmount();d.remove();return [out.map(t=>Number(t.replace(/[^0-9]/g,''))),c,e]}""")
        v,c,e=seen; res['montant : de 1000 à 2000 sans reculer']=v[0]==1000 and v[-1]==2000 and v==sorted(v) and any(1000<x<2000 for x in v); res['montant : éclat vert puis plus rien']='amount-up' in c and 'amount' not in e
        # chargement : forme grise, texte gardé pour les lecteurs d'écran
        pg.route('**/api/matieres',lambda r: None); nav('Marché'); pg.wait_for_timeout(1200)
        res['chargement : forme grise']=pg.locator('.waiting').count()>0 and pg.get_by_role('status').filter(has_text='Lecture des cours…').count()>0
    except Exception as ex: errs.append('exception '+str(ex)[:500])
    res['aucune erreur de page']=not errs
    for k,x in res.items(): print('OK ' if x else 'KO ',k)
    for x in errs: print(x)
    b.close()
