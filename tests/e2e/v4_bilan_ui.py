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
    pg.evaluate("window.dispatchEvent(new Event('beforeprint'))"); pg.emulate_media(media='print'); pg.wait_for_timeout(500)
    res['impression : menu caché']=not pg.locator('aside').is_visible() and pg.get_by_text('D’où vient l’écart').is_visible()
    sheets=len(re.findall(rb'/Type\s*/Page\b', pg.pdf(path='out/bilan.pdf', format='A4', print_background=True))); res['le PDF va jusqu’au bout, sur plusieurs feuilles']=sheets>1
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    print('erreurs',errs); b.close()
