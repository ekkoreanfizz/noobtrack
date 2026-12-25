import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); errs=[]
NEED={'moderne':['Inter Variable'],'sobre':['Inter Variable'],'editorial':['Fraunces Variable'],'douce':['Manrope Variable'],'lisible':['Atkinson Hyperlegible']}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:200]))
    seed(pg)
    shots=[]
    for f in ['moderne','sobre','editorial','douce','lisible']:
        pg.evaluate("(f)=>{const a=JSON.parse(localStorage.getItem('noobtrack-appearance')||'{}');a.font=f;localStorage.setItem('noobtrack-appearance',JSON.stringify(a))}", f)
        pg.reload(); pg.wait_for_timeout(1500)
        pg.evaluate("document.fonts.ready")
        loaded=pg.evaluate("[...document.fonts].filter(x=>x.status==='loaded').map(x=>x.family)")
        print('OK ' if set(NEED[f])<=set(loaded) else 'KO ', f, sorted(set(loaded)))
        path=f'{OUT}/font_{f}.png'; pg.screenshot(path=path, clip={'x':240,'y':0,'width':1200,'height':560}); shots.append(path)
    ims=[Image.open(s) for s in shots]
    W=ims[0].width//2; H=ims[0].height//2
    sheet=Image.new('RGB',(W*2+20, (H+10)*3),'#E5E0D8')
    for i,im in enumerate(ims):
        sheet.paste(im.resize((W,H)),((i%2)*(W+20),(i//2)*(H+10)))
    sheet.save(f'{OUT}/polices_comparaison.png')
    pg.get_by_role('button',name='Réglages').first.click(); pg.get_by_role('tab',name='Apparence').click(); pg.wait_for_timeout(300)
    pg.get_by_text('Police',exact=True).scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/reglage_police.png')
print('KO ' if errs else 'OK ','aucune erreur de page',errs)
