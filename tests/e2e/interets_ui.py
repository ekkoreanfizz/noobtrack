import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
norm=lambda t: t.replace('\u202f',' ').replace('\xa0',' ')
def st(pg):
    m=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); return m['years'][str(m['currentYear'])]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.clock.set_fixed_time(datetime.datetime(2026,12,25,12)); seed(pg)
    pg.get_by_role('button',name='Épargne').first.click(); pg.get_by_role('heading',name='Tes livrets').wait_for()
    res['rien en décembre']=pg.get_by_role('region',name='Intérêts de 2026').count()==0
    pg.clock.set_fixed_time(datetime.datetime(2027,1,1,12)); pg.reload()
    pg.get_by_role('button',name='Épargne').first.click(); card=pg.get_by_role('region',name='Intérêts de 2026')
    try: card.wait_for(timeout=8000)
    except Exception: pass
    pg.wait_for_timeout(600); pg.screenshot(path=os.environ.get('SHOT',f'{OUT}/interets.png'))
    if card.count():
        la=pg.get_by_label('Intérêts de 2026, Livret A'); ld=pg.get_by_label('Intérêts de 2026, LDDS')
        # Livret A: 2 200 € all year (35,20) + 5 800 € from 16 March (9 fortnights at 1,5 %, 10 at 1,7 %: 73,71); paid on 1 March.
        res['Livret A calculé']=la.input_value()=='108,91'; res['LDDS calculé']=ld.input_value()=='57,76'
        res['départ montré']='2 200 € au 1ᵉʳ janvier 2026, 5 800 € versés' in norm(card.inner_text())
        card.get_by_role('button',name='Ajouter au solde').first.click(); la.wait_for(state='detached')
        s=st(pg); d=s['savingsDeposits'][-1]
        res['ajouté une fois, daté du 31 décembre']=s['savingsAccounts'][0]['balance']==8108.91 and d['date']=='2026-12-31' and d['interest']
        card.get_by_label('Déjà dans mon solde').check(); res['déjà dedans : recalculé']=ld.input_value()=='56,85'
        card.get_by_role('button',name='Noter seulement').click(); card.wait_for(state='detached')
        s=st(pg); res['déjà dedans : solde inchangé']=s['savingsAccounts'][1]['balance']==3610 and s['savingsDeposits'][-1]['inBalance']
        pg.get_by_role('status').get_by_role('button',name='Annuler').click(); card.wait_for(); res['annuler']=ld.input_value()=='57,76'
    else: res['carte affichée']=False
    b.close()
res['sans erreur']=not errs
for k,v in res.items(): print('OK' if v else 'KO',k)
print(errs)
sys.exit(0 if all(res.values()) else 1)
