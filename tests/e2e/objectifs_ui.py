# Objectifs par catégorie dans le Budget : fixer, changer, retirer, annuler. Opérations fictives.
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ').replace('\n',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=str(seed(pg)); data=lambda: json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
    try:
        L=[('EMPLOYEUR FICTIF',3000,'Revenu'),('SUPERMARCHE FICTIF',-210,'Courses'),('RESTO FICTIF',-140,'Restaurants'),('BAILLEUR FICTIF',-500,'Loyer'),('BOUTIQUE FICTIVE',-70,'Shopping'),('NAVETTE FICTIVE',-90,'Transports')]
        ops=[dict(id=f'o{m}{i}',key=f'o{m}{i}',date=f'{y}-{m}-{3+i:02d}',label=l,raw=l,amount=a,category=c) for m in (11,12) for i,(l,a,c) in enumerate(L)]
        plan=[dict(id='g1',name='Courses',category='Courses',kind='courante',amount=300),dict(id='g2',name='Restos',category='Restaurants',kind='courante',amount=120),dict(id='g3',name='Abonnement',category='Transports',kind='fixe',amount=60),dict(id='g4',name='Taxi',category='Transports',kind='courante',amount=40)]
        pg.evaluate("([y,ops,plan])=>{const k='fin-tracker-v2',d=JSON.parse(localStorage.getItem(k)),s=d.years[y];s.realOps=ops;s.budgetExpenses.push(...plan);localStorage.setItem(k,JSON.stringify(d))}",[y,ops,plan])
        pg.reload(); pg.get_by_role('button',name='Budget').first.click()
        goals=pg.get_by_role('group',name='Tes objectifs'); rest=pg.get_by_role('group',name='Tes autres dépenses'); goals.wait_for(); t=norm(goals.inner_text())
        res['mois fini : tenu ou dépassé']='2 sur 3 tenus' in t and '210 € sur 300 € tenu' in t and '140 € sur 120 € +20 €' in t and '90 € sur 100 € tenu' in t
        res['loyer : pas d’objectif proposé']='500,00 € non prévu' in norm(rest.inner_text())
        pg.get_by_role('button',name='Mois suivant').click(); goals.get_by_text('reste 90 €').wait_for(); t=norm(goals.inner_text())
        res['mois en cours : ce qui reste']='tenus pour l’instant' in t and 'reste 10 €' in t
        rest.get_by_role('button',name='Fixer un objectif').first.click(); f=pg.get_by_label('Objectif Shopping'); f.wait_for()
        res['moyenne proposée']=f.input_value()=='70' and 'Tu dépenses 70 € par mois en moyenne' in norm(rest.inner_text())
        f.fill('60'); pg.get_by_role('button',name='Valider').click(); goals.get_by_text('+10 €').wait_for()
        line=lambda: [e for e in data()['budgetExpenses'] if e['category']=='Shopping']
        pg.wait_for_timeout(400); res['même montant que le budget prévu']=[(e['kind'],e['amount']) for e in line()]==[('courante',60)]
        res['novembre garde son budget']=not any(e['category']=='Shopping' for e in data()['budgetMonths']['10']['budgetExpenses'])
        pg.get_by_role('button',name='Annuler').click(); rest.get_by_text('Shopping').wait_for(); pg.wait_for_timeout(400); res['annulé']=line()==[]
        pg.get_by_role('button',name='Changer l’objectif Transports').click(); f=pg.get_by_label('Objectif Transports'); f.fill('50')
        res['sous la part fixe : refusé']=pg.get_by_role('button',name='Valider').is_disabled(); f.fill('150'); f.press('Enter'); goals.get_by_text('reste 60 €').wait_for()
        pg.get_by_role('button',name='Changer l’objectif Courses').click(); pg.get_by_role('button',name='Retirer').click(); rest.get_by_text('Courses').wait_for(); pg.wait_for_timeout(400)
        res['retiré, la part fixe reste']={e['name']:e['amount'] for e in data()['budgetExpenses'] if e['id'].startswith('g')}=={'Restos':120,'Abonnement':60,'Taxi':90}
        if len(sys.argv)>1: goals.scroll_into_view_if_needed(); pg.screenshot(path=sys.argv[1]+'/objectifs.png')
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
