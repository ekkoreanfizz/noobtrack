import re
import os,sys,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':1100}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    y=seed(pg)
    snaps=[{'date':f'2026-{mm:02d}-{dd:02d}','total':100000+mm*1500+dd*10,'savings':8000+mm*200,'investments':5000+mm*600+dd*10,'employeeSavings':0,'realEstate':87000+mm*700} for mm in range(1,13) for dd in (1,15,28) if (mm,dd)<=(12,9)]
    pg.evaluate("(v)=>localStorage.setItem('networth-snapshots-v1',v)", json.dumps(snaps)); pg.reload(); pg.wait_for_timeout(1500)
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Bilan")')).click(); pg.wait_for_timeout(1500)
    pg.get_by_role('button',name='Mois précédent').click(); pg.wait_for_timeout(500)
    t=norm(pg.inner_text('main'))
    res['novembre affiché']='Novembre 2026' in t
    # écart nov = snap(30/11 <= 28/11) - snap(31/10 -> 28/10)
    res['écart nov +1 500']='+1 500 €' in t
    pg.locator('main').screenshot(path='out/bilan_mois.png')
    pg.get_by_role('tab',name='Année',exact=True).click(); pg.wait_for_timeout(800)
    t=norm(pg.inner_text('main')); res['année : mois par mois']='Patrimoine mois par mois' in t
    pg.locator('main').screenshot(path='out/bilan_annee.png')
    def sheets(name):
        raw=pg.pdf(path=f'out/{name}.pdf', prefer_css_page_size=True, print_background=True); pg.evaluate("window.dispatchEvent(new Event('beforeprint'))"); pg.emulate_media(media='print')
        paper=pg.locator('.paper'); t=norm(paper.inner_text()); rings=paper.locator('svg circle[stroke-dasharray]').count()
        seen=not pg.locator('aside').is_visible() and not pg.locator('main').is_visible() and paper.is_visible()
        # Nothing cut: what a sheet holds is never taller than the sheet.
        fits=pg.evaluate("[...document.querySelectorAll('.paper-sheet')].every(s=>s.firstElementChild.getBoundingClientRect().height<=s.getBoundingClientRect().height+1)")
        pg.emulate_media(media='screen'); pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); pg.locator('.paper').wait_for(state='detached')
        return len(re.findall(rb'/Type\s*/Page\b', raw)), t, rings, seen, fits
    n,t,rings,seen,fits=sheets('bilan_annee')
    res['PDF de l’année : deux feuilles, rien de coupé']=n==2 and fits; res['PDF : ses feuilles seules, sans la page ni le menu']=seen
    res['PDF de l’année : camemberts et mois par mois']=rings>=4 and all(x in t for x in ('Où est ton patrimoine','Où est parti ton argent cette année','D’où vient l’écart de l’année','2026, mois par mois'))
    pg.get_by_role('tab',name='Mois',exact=True).click(); pg.get_by_text('D’où vient l’écart du mois').wait_for()
    n,t,rings,seen,fits=sheets('bilan_mois'); res['PDF du mois : une feuille, rien de coupé']=n==1 and fits and seen
    res['PDF du mois : mêmes chiffres que l’écran']='Bilan novembre 2026' in t and '+1 500 €' in t and rings>=4
    pg.evaluate("window.print=()=>{window.__nom=document.title}"); pg.get_by_role('button',name='Télécharger en PDF').click(); res['fichier proposé au nom du mois']=pg.evaluate('window.__nom')=='Bilan novembre 2026'
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    print('erreurs',errs); b.close()
