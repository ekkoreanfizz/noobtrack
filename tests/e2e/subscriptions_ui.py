"""Abonnements du Budget : alertes, marques, rappel « À faire ». Données fictives."""
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from datetime import date
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
norm=lambda t: t.replace('\u202f',' ').replace('\xa0',' ')
def ym(n,d):  # le jour d, il y a n mois
    t=date.today(); m=t.year*12+t.month-1-n; return f'{m//12}-{m%12+1:02d}-{d:02d}'
def ops():
    o=[]; add=lambda dt,l,a,c: o.append(dict(id=f'r{len(o)}',date=dt,label=l,raw=l,amount=-a,category=c,key=f'r{len(o)}'))
    for n in range(24,0,-1): add(ym(n,3),'EPICERIE',40+n,'Courses'); add(ym(n,28),'EPICERIE',60+2*n,'Courses')
    for n in range(8,0,-1): add(ym(n,5),'STREAMFLIX',15.99 if n==1 else 13.49,'Abonnements'); add(ym(n,8),'JEUX EN LIGNE',4.99,'Loisirs'); add(ym(n,2),'BOX INTERNET',29.99,'Internet/Tél')
    for n in (10,7,4,1): add(ym(n,12),'ASSURANCE HABITATION',45,'Assurances')
    for n in range(12,3,-1): add(ym(n,6),'SALLE DE SPORT',29.99,'Sport')
    add(ym(1,14),'CLOUD PHOTO',2.99,'Abonnements')
    return o
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg); key='fin-tracker-v2'
    st=json.loads(pg.evaluate(f"localStorage.getItem('{key}')")); st['years'][y]['realOps']=ops()
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",json.dumps(st)); pg.reload(); pg.wait_for_timeout(1500)
    res['rappel À faire']=pg.get_by_text('Abonnements : 2 points à regarder').count()==1
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(900)
    card=pg.locator('section',has=pg.get_by_role('heading',name='Tes abonnements et prélèvements')).last
    txt=lambda: norm(card.inner_text())
    t=txt()
    res['hausse']='STREAMFLIX a augmenté' in t and '+2,50 €' in t and '30 € de plus par an' in t
    res['nouveau']='Nouveau : CLOUD PHOTO' in t and 'rythme à confirmer' in t
    res['trimestre']='Tous les 3 mois' in t and '180 €' in t
    res['arrêté']='Arrêté : SALLE DE SPORT' in t
    res['courses absentes']='EPICERIE' not in t
    card.screenshot(path=f'{OUT}/abonnements.png')
    card.get_by_role('group',name='Nouveau : CLOUD PHOTO').get_by_role('button',name='C’est voulu').click(); pg.wait_for_timeout(200)
    res['alerte vue']='Nouveau : CLOUD PHOTO' not in txt()
    card.get_by_role('button',name='Actions pour BOX INTERNET').click(); pg.get_by_text('Pas un abonnement',exact=True).click(); pg.wait_for_timeout(200)
    res['retiré']='BOX INTERNET' not in txt() and '1 ligne retirée par toi' in txt()
    card.get_by_role('button',name='Remettre').click(); pg.wait_for_timeout(200); res['remis']='BOX INTERNET' in txt()
    card.get_by_role('button',name='Actions pour JEUX EN LIGNE').click(); pg.get_by_role('menuitem',name='À résilier').or_(pg.get_by_text('À résilier',exact=True)).last.click(); pg.wait_for_timeout(300)
    res['à résilier']='à résilier' in txt() and 'encore prélevé' not in txt()
    pg.wait_for_timeout(700)
    st=json.loads(pg.evaluate(f"localStorage.getItem('{key}')")); s=st['years'][y]; res['marque enregistrée']=s['subscriptionMarks'].get('JEUX EN LIGNE',{}).get('status')=='cancel'
    s['subscriptionMarks']['JEUX EN LIGNE']['on']=ym(2,20)
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",json.dumps(st)); pg.reload(); pg.wait_for_timeout(1300)
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(900)
    res['encore prélevé']='JEUX EN LIGNE est encore prélevé' in txt()
    card.get_by_role('button',name='Voir les paiements').first.click(); pg.wait_for_timeout(200)
    card.screenshot(path=f'{OUT}/abonnements_resilier.png')
    card.get_by_role('button',name='Je le garde').click(); pg.wait_for_timeout(200); res['je le garde']='encore prélevé' not in txt()
    b.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
print('erreurs :',errs or 'aucune')
