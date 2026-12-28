"""Le grand cadre de couleur a la même hauteur d'une page à l'autre, budget équilibré ou non ; celui de la Vue d’ensemble, lui, remplit la fenêtre. Données inventées."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from debords import big_state,snapshots
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
PAGES=['Épargne','Investissements','Épargne salariale','Immobilier','Crédits','Objets de valeur','Budget','Fiscalité','Bilan','Avenir']
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/opt/pw-browsers/chromium'),args=['--no-sandbox']); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(20000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); y=seed(pg); st=big_state(json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")),y,1)
    def measure(case,pages,w=1440):
        pg.set_viewport_size({'width':w,'height':900}); hs={}
        for n in pages:
            pg.locator('aside button').filter(has=pg.locator(f'span:text-is("{n}")')).first.click(); pg.locator('.page-band').first.wait_for(); pg.wait_for_timeout(500)
            hs[n]=round(pg.locator('.page-band').first.bounding_box()['height']); pg.screenshot(path=f'{OUT}/hauteur_{case}_{PAGES.index(n)}.png')
        print('OK ' if len(set(hs.values()))==1 else 'KO ',f'même hauteur, {case}',hs)
    def load(s):
        pg.evaluate("([s,n])=>{localStorage.setItem('fin-tracker-v2',s);localStorage.setItem('networth-snapshots-v1',n)}",[json.dumps(s),json.dumps(snapshots(y,1))]); pg.reload(); pg.locator('aside').wait_for(); pg.wait_for_timeout(800)
    load(st); measure('écran large',PAGES); measure('petit écran',PAGES,1280)
    # Vue d'ensemble : le cadre prend la hauteur qui reste, la page finit en bas de la fenêtre sans défiler (fenêtres d'Aubin).
    pg.locator('aside button').filter(has=pg.locator('span:text-is("Vue d’ensemble")')).first.click()
    for w,hh,z in ((2535,1345,'80'),(1920,1009,'90')):
        pg.evaluate("z=>localStorage.setItem('noobtrack-zoom',z)",z); pg.set_viewport_size({'width':w,'height':hh}); pg.reload(); pg.locator('.dash-band').wait_for(); pg.wait_for_timeout(800)
        left,hb=pg.evaluate("()=>{const m=document.getElementById('main-scroll'),z=+getComputedStyle(document.documentElement).zoom||1,c=[...m.querySelectorAll('section')].at(-1).getBoundingClientRect();return [m.scrollHeight>m.clientHeight+1?-1:Math.round((m.getBoundingClientRect().bottom-c.bottom)/z),Math.round(m.querySelector('.dash-band').getBoundingClientRect().height/z)]}")
        pg.screenshot(path=f'{OUT}/hauteur_ensemble_{w}.png'); print('OK ' if 0<=left<=40 and hb>=364 else 'KO ',f'Vue d’ensemble {w} × {hh} : finit en bas de la fenêtre, sans défiler',left,hb)
    pg.evaluate("localStorage.removeItem('noobtrack-zoom')"); pg.set_viewport_size({'width':1440,'height':900})
    st['years'][y]['budgetSavings'][0]['amount']=90000; load(st); measure('budget du relevé',['Investissements','Budget'])
    h=lambda: round(pg.locator('.page-band').first.bounding_box()['height']); big=h()
    pg.get_by_role('button',name='Mois suivant').click(); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/hauteur_budget_prevu.png')
    print('OK ' if h()==big and 'pas tenable' in pg.locator('.page-band').inner_text() else 'KO ','budget prévu qui ne tient pas : même hauteur',h())
    pg.locator('aside button').filter(has=pg.locator('span:text-is("Bilan")')).first.click(); pg.wait_for_timeout(500)
    for t in ('Année','Mon année'):
        pg.get_by_role('tab',name=t).first.click(); pg.wait_for_timeout(700); pg.screenshot(path=f'{OUT}/hauteur_{t}.png')
        print('OK ' if h()==big else 'KO ',f'Bilan, {t} : même hauteur',h())
    print('KO ' if errs else 'OK ','aucune erreur de page',errs[:3]); b.close()
