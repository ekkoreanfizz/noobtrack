"""Bulles au survol : d'où viennent les montants (patrimoine, dépenses, mois par mois, bilan). Données fictives."""
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from datetime import date,timedelta
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; norm=lambda t: t.replace('\u202f',' ').replace('\xa0',' ').replace('\n',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':1000}); pg.set_default_timeout(8000); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg); st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); s=st['years'][y]
    op=lambda i,m,l,a,c: dict(id=f'r{i}',key=f'r{i}',date=f'{y}-{m:02d}-10',label=l,raw=l,amount=a,category=c)
    s['realOps']=[op(0,11,'EMPLOYEUR DEMO',3000,'Revenu')]+[op(i+1,11,l,-a,'Loisirs') for i,(l,a) in enumerate([('CINEMA',10),('CINEMA',12),('LIVRES',40),('CONCERT',60),('PISCINE',5),('MUSEE',8),('JEUX',30)])]
    end=date.today(); nw=[]
    for i in range(80,0,-1):
        d=end-timedelta(days=i); inv=13000+(200 if i<40 else 0); sav=11000+(500 if i<40 else 0); nw.append(dict(date=d.isoformat(),total=inv+sav+95000,savings=sav,investments=inv,employeeSavings=0,realEstate=95000,valuables=0))
    pg.evaluate("([v,n])=>{localStorage.setItem('fin-tracker-v2',v);localStorage.setItem('networth-snapshots-v1',n);localStorage.setItem('noobtrack-cartes-ouvertes',JSON.stringify({'budget-mois':true}))}",[json.dumps(st),json.dumps(nw)]); pg.reload(); pg.wait_for_timeout(1500)
    tip=lambda: norm(' '.join(pg.locator('div.shadow-lg.num:visible').all_inner_texts()))
    def sweep(sel,want,n=60):
        w=pg.locator(sel).first; w.scroll_into_view_if_needed(); pg.wait_for_timeout(300); bx=w.bounding_box()
        for i in range(1,n):
            pg.mouse.move(bx['x']+bx['width']*i/n,bx['y']+bx['height']*.6); pg.wait_for_timeout(30); t=tip()
            if all(x in t for x in want): return True
        print('  dernière bulle :',t); return False
    menu=lambda n: (pg.locator('aside nav button').filter(has=pg.locator(f'span:text-is("{n}")')).click(),pg.wait_for_timeout(900))
    res['patrimoine : les postes qui ont bougé']=sweep('section[aria-label="Patrimoine net"] .recharts-wrapper',['+700 €','Épargne +500 €','Investissements +200 €'],260)
    menu('Budget'); pg.get_by_text('Loisirs',exact=True).first.hover(); pg.wait_for_timeout(120)
    late=lambda: float(pg.locator('.tip-late').evaluate('e=>getComputedStyle(e).opacity')); res['dépenses : rien en passant vite']=late()<0.5; pg.wait_for_timeout(700); res['dépenses : la bulle arrive']=late()>0.9; t=tip()
    res['dépenses : les plus grosses, puis les autres']='Loisirs CONCERT 60 € LIVRES 40 € JEUX 30 € CINEMA ×2 22 € et 2 autres 13 €' in t
    res['mois par mois : revenus et dépenses']=sweep('section[aria-label="Mois par mois"] .recharts-wrapper',['nov.','Revenus 3 000 €','Dépenses −165 €'])
    menu('Bilan'); pg.get_by_role('tab',name='Année',exact=True).click(); pg.wait_for_timeout(700)
    res['bilan : les causes de l’écart']=sweep('section:has(h2:text-is("Patrimoine mois par mois")) .recharts-wrapper',['Écart du patrimoine','Crédit remboursé'])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
