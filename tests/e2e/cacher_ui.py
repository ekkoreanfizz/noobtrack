"""L'œil du menu cache tous les montants : aucun ne reste lisible, sur toutes les pages et leurs onglets. Données inventées."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from debords import big_state,snapshots
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
PAGES=['Vue d’ensemble','Épargne','Investissements','Épargne salariale','Immobilier','Crédits','Objets de valeur','Marché','Secteurs','Mes titres','Ressources','Budget','Fiscalité','Avenir','Bilan','Réglages']
# Every visible text or field holding an amount, not blurred by itself or by an element around it.
SEEN="""(re)=>{const R=new RegExp(re),out=[],blur=e=>{for(;e;e=e.parentElement)if(getComputedStyle(e).filter.includes('blur'))return true;return false};
const add=(e,t)=>{const r=e.getBoundingClientRect();if(r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'&&!blur(e))out.push(t.trim().slice(0,90))};
for(const e of document.querySelectorAll('body *')){if(['SCRIPT','STYLE'].includes(e.tagName))continue;
if(e.tagName==='INPUT'){if(['decimal','numeric'].includes(e.inputMode)||e.type==='number')if(R.test(e.value+' €'))add(e,'champ '+(e.getAttribute('aria-label')||'')+' '+e.value);continue}
if(e.tagName==='OPTION'){if(e.selected&&R.test(e.textContent))add(e.closest('select'),'liste '+e.textContent);continue}
const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join('');const t=e.tagName==='text'?e.textContent:own;if(R.test(t))add(e,t)}return out}"""
EURO=r'\d[\d\s.,]*(k|M|Md)?\s*€|\d\s*k\s*$|(?<![\d,.])\d{1,3}\s\d{3}(?!\d)(?![\d\s,]*%)'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(20000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); y=seed(pg); st=big_state(json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")),y,1)
    pg.evaluate("([s,n])=>{localStorage.setItem('fin-tracker-v2',s);localStorage.setItem('networth-snapshots-v1',n)}",[json.dumps(st),json.dumps(snapshots(y,1))])
    pg.reload(); pg.locator('aside').wait_for(); pg.wait_for_timeout(800); pg.screenshot(path=f'{OUT}/cacher_avant.png')
    eye=pg.locator('aside').get_by_role('button',name='Cacher les montants',exact=True)
    print('OK ' if len(pg.evaluate(SEEN,EURO))>10 else 'KO ','montants visibles avant le clic')
    eye.click(); pg.mouse.move(700,2); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/cacher_apres.png')
    print('OK ' if eye.get_attribute('aria-pressed')=='true' else 'KO ','l’œil est barré')
    soft=pg.locator('main .page-band [data-amount]').evaluate_all("l=>l.map(e=>[parseFloat(getComputedStyle(e).fontSize),parseFloat(getComputedStyle(e).filter.slice(5))])")
    print('OK ' if soft and all(f>=s*0.3 for s,f in soft) else 'KO ','les grands montants sont assez flous pour ne pas se lire',soft[:3])
    for n in PAGES:
        pg.locator('aside button').filter(has=pg.locator(f'span:text-is("{n}")')).first.click(); pg.mouse.move(700,2); left=[]
        pg.wait_for_function("n=>[...document.querySelectorAll('main h1')].some(h=>h.textContent.trim().startsWith(n))",arg=n); pg.wait_for_timeout(700)
        for i in range(max(1,pg.locator('main [role=tab]').count())):
            if i: pg.locator('main [role=tab]').nth(i).click(); pg.mouse.move(700,2); pg.wait_for_timeout(500)
            left+=pg.evaluate(SEEN,os.environ.get('MOTIF',EURO)); pg.screenshot(path=f'{OUT}/cacher_{PAGES.index(n)}_{i}.png')
        print('KO ' if left else 'OK ',f'{n} : aucun montant lisible',list(dict.fromkeys(left))[:40] or '')
    pg.locator('aside button').filter(has=pg.locator('span:text-is("Bilan")')).first.click(); pg.wait_for_timeout(700); pg.emulate_media(media='print')
    shown=pg.locator('.bilan-print [data-amount]').evaluate_all("l=>l.map(e=>getComputedStyle(e).filter)")
    print('OK ' if shown and set(shown)=={'none'} else 'KO ','le PDF du Bilan garde ses montants',len(shown)); pg.emulate_media(media='screen')
    pg.reload(); pg.locator('aside').wait_for(); pg.wait_for_timeout(500)
    print('OK ' if eye.get_attribute('aria-pressed')=='true' and not pg.evaluate(SEEN,EURO) else 'KO ','toujours cachés après avoir rouvert l’appli')
    pg.locator('aside button').filter(has=pg.locator('span:text-is("Épargne")')).first.click(); pg.wait_for_timeout(600)
    box=pg.locator('main .page-band .recharts-surface, main .page-band svg').last.bounding_box()
    pg.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2); pg.wait_for_timeout(400); left=pg.evaluate(SEEN,EURO); pg.screenshot(path=f'{OUT}/cacher_bulle.png')
    print('KO ' if left else 'OK ','bulle d’une courbe : aucun montant lisible',left[:5] or '')
    pg.locator('aside button').filter(has=pg.locator('span:text-is("Investissements")')).first.click(); pg.wait_for_timeout(800)
    pg.locator('main').get_by_text('PEA',exact=True).last.click(); pg.wait_for_timeout(700); pg.mouse.move(700,2); left=pg.evaluate(SEEN,EURO)
    order=pg.get_by_role('button',name='Nouvel ordre').first; order.click(); pg.wait_for_timeout(700); pg.mouse.move(700,2); pg.wait_for_timeout(300); left+=pg.evaluate(SEEN,EURO); pg.screenshot(path=f'{OUT}/cacher_ordre.png')
    print('KO ' if left else 'OK ','un compte et sa fenêtre d’achat : aucun montant lisible',left[:8] or '')
    pg.reload(); pg.locator('aside').wait_for(); pg.wait_for_timeout(500)
    amount=pg.locator('main [data-amount]').first; amount.hover(); pg.wait_for_timeout(300)
    print('OK ' if amount.evaluate("e=>getComputedStyle(e).filter")=='none' else 'KO ','un montant survolé se lit')
    # The arrow: only the menu, then only the home page.
    side="()=>{const l=[...document.querySelectorAll('[data-amount]')].map(e=>[!!e.closest('[data-menu]'),getComputedStyle(e).filter!=='none']);return [l.filter(x=>x[0]).every(x=>x[1]),l.filter(x=>!x[0]).every(x=>x[1]),l.filter(x=>x[0]).some(x=>x[1]),l.filter(x=>!x[0]).some(x=>x[1])]}"
    page=lambda n: (pg.locator('aside button').filter(has=pg.locator(f'span:text-is("{n}")')).first.click(), pg.mouse.move(700,2), pg.wait_for_timeout(700))
    box=lambda n: pg.get_by_role('checkbox',name=n)
    page('Vue d’ensemble'); pg.get_by_role('button',name='Choisir où cacher').click(); box('Vue d’ensemble').wait_for(); pg.screenshot(path=f'{OUT}/cacher_choix.png')
    box('Vue d’ensemble').click(); box('Toutes les autres pages').click(); pg.mouse.move(700,2); pg.wait_for_timeout(400)
    print('OK ' if box('Menu de gauche').is_disabled() else 'KO ','un endroit reste toujours choisi')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); pg.screenshot(path=f'{OUT}/cacher_menu_seul.png')
    a=pg.evaluate(side); page('Épargne'); c=pg.evaluate(side)
    print('OK ' if a==c==[True,False,True,False] else 'KO ','menu de gauche seul',a,c)
    page('Vue d’ensemble'); pg.get_by_role('button',name='Choisir où cacher').click(); box('Vue d’ensemble').click(); box('Menu de gauche').click(); pg.keyboard.press('Escape'); pg.mouse.move(700,2); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/cacher_accueil_seul.png')
    a=pg.evaluate(side); page('Épargne'); c=pg.evaluate(side)
    print('OK ' if a==[False,True,False,True] and c==[False,False,False,False] else 'KO ','Vue d’ensemble seule',a,c)
    pg.reload(); pg.locator('aside').wait_for(); pg.wait_for_timeout(500); a=pg.evaluate(side)
    print('OK ' if a==[False,True,False,True] else 'KO ','choix gardé après avoir rouvert l’appli',a)
    eye.click(); pg.wait_for_timeout(300)
    print('OK ' if len(pg.evaluate(SEEN,EURO))>10 and not pg.locator('[data-amount]').count() else 'KO ','un second clic les affiche')
    print('KO ' if errs else 'OK ','aucune erreur de page',errs[:3]); b.close()
