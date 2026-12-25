"""Prélèvements à vérifier (Budget) : doublon, inconnu, montant inhabituel, « C'est normal », rappel « À faire ». Données fictives."""
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from datetime import date
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
norm=lambda t: t.replace('\u202f',' ').replace('\xa0',' ')
def ym(n,d):  # le jour d, il y a n mois
    t=date.today(); m=t.year*12+t.month-1-n; return f'{m//12}-{m%12+1:02d}-{d:02d}'
def ops():
    o=[]; add=lambda dt,l,a,c,k='CARTE': o.append(dict(id=f'r{len(o)}',date=dt,label=l,raw=f'{k} {l}',amount=-a,category=c,key=f'r{len(o)}'))
    for n in range(10,0,-1):
        add(ym(n,1),'EMPLOYEUR DEMO',-2300,'Revenu','VIR'); add(ym(n,3),'EPICERIE',40+n,'Courses'); add(ym(n,28),'EPICERIE',60+2*n,'Courses')
        add(ym(n,5),'MOBILE PLUS',19.99,'Internet/Tél','PRLV SEPA'); add(ym(n,10),'ENERGIE VERTE',62 if n>1 else 184.3,'Énergie','PRLV SEPA'); add(ym(n,8),'STREAMFLIX',13.49,'Abonnements')
    add(ym(1,9),'MOBILE PLUS',19.99,'Internet/Tél','PRLV SEPA'); add(ym(1,14),'SERVICES WEB LTD',39.9,'À classer','PRLV SEPA')
    return o
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg); key='fin-tracker-v2'
    st=json.loads(pg.evaluate(f"localStorage.getItem('{key}')")); st['years'][y]['realOps']=ops()
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",json.dumps(st)); pg.reload(); pg.wait_for_timeout(1500)
    res['rappel À faire']=pg.get_by_text('3 prélèvements ou paiements à vérifier').count()==1
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(900)
    card=pg.locator('section',has=pg.get_by_role('heading',name='Prélèvements à vérifier',exact=True)).last
    txt=lambda: norm(card.inner_text()); t=txt()
    res['fermée : la première et le nombre']='MOBILE PLUS : deux fois le même montant' in t and '2 autres à vérifier' in t and 'SERVICES WEB' not in t
    pg.screenshot(path=f'{OUT}/debits_page.png')
    card.get_by_role('button',name='Prélèvements à vérifier',exact=True).click(); pg.wait_for_timeout(600); t=txt()
    res['doublon']='même montant le 5' in t and '2 × 19,99 €' in t
    res['inconnu']='premier prélèvement, le 14' in t
    res['inhabituel']='jamais plus de 62,00 € avant' in t
    res['ordre']=t.rindex('MOBILE PLUS')<t.index('SERVICES WEB')<t.index('ENERGIE VERTE')
    res['habituels absents']='STREAMFLIX' not in t and 'EPICERIE' not in t
    card.screenshot(path=f'{OUT}/debits.png'); pg.screenshot(path=f'{OUT}/debits_ouvert.png')
    normal=lambda n: (card.get_by_role('button',name=f'C’est normal : {n}').click(),pg.wait_for_timeout(250))
    normal('MOBILE PLUS'); res['normal']='2 ×' not in txt() and '1 ligne notée normale par toi' in txt()
    pg.wait_for_timeout(700); s=json.loads(pg.evaluate(f"localStorage.getItem('{key}')"))['years'][y]; res['enregistré']=len(s.get('debitsSeen',[]))==1
    card.get_by_role('button',name='Remettre').click(); pg.wait_for_timeout(250); res['remis']='2 × 19,99 €' in txt()
    for n in ('MOBILE PLUS','SERVICES WEB LTD','ENERGIE VERTE'): normal(n)
    res['tout vérifié']='rien d’inhabituel dans tes derniers relevés' in txt() and 'Rien d’inhabituel.' in txt()
    card.screenshot(path=f'{OUT}/debits_vide.png')
    b.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
print('erreurs :',errs or 'aucune')
