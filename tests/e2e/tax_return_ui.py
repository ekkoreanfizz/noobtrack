import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return ' '.join(t.replace('\u202f',' ').replace('\xa0',' ').split())
def full(pg): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    cx=b.new_context(viewport={'width':1440,'height':900},permissions=['clipboard-read','clipboard-write']); pg=cx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg); st=full(pg); s=st['years'][y]
    s['brokerEnvelopes']+=[{'id':'cto','name':'Compte-titres','kind':'CTO','cash':200},{'id':'av','name':'Assurance vie','kind':'Assurance Vie','cash':0,'openedOn':'2021-09-15'}]
    s['holdings'].append(dict(id='x2',name='Exemple B',ticker='EXB',type='Action',sectors=[],regions=[],qty=0,pru=0,price=61,dividend=0,envelopeId='cto'))
    for i,side,q,px,d in (('q2','buy',30,50,'03-02'),('q3','sell',15,72,'09-02')): s['brokerOrders'].append(dict(id=i,envelopeId='cto',ticker='EXB',name='Exemple B',side=side,qty=q,price=px,fees=0,ttf=0,date=f'{y}-{d}'))
    s['dividends']=[{'id':'dv','date':f'{y}-06-10','envelopeId':'cto','ticker':'EXB','name':'Exemple B','amount':21}]
    s['taxProfile']={'income':45000,'withheld':4300,'perPayment':2000,'couple':False,'children':0}
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(1000)
    pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='Préparer ma déclaration').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    for k in (f'Revenus de {y}, à déclarer au printemps {int(y)+1}','0 fait sur 2','6NS Versements sur ton PER','3VG Gains de tes ventes','330 €','1AJ Salaires','8HV Impôt déjà prélevé','2DC Dividendes','aucun retrait noté','8UU'): res[k]=k in t
    pg.get_by_role('button',name='Versements sur ton PER : copier le montant').click(); pg.wait_for_timeout(200)
    res['montant copié']=pg.evaluate('navigator.clipboard.readText()')=='2000'
    pg.get_by_role('button',name='+ Don d’aide aux personnes').click(); pg.wait_for_timeout(200)
    f=pg.get_by_label('Montant : Dons d’aide aux personnes en difficulté'); res['champ prêt à taper']=f.evaluate('e=>e===document.activeElement')
    f.fill('200'); f.press('Enter'); pg.wait_for_timeout(200); pg.get_by_role('button',name='Salaires : marquer vérifié').click(); pg.wait_for_timeout(200)
    t=norm(pg.inner_text('main')); res['1 fait sur 3']='1 fait sur 3' in t; res['7UD 200 €']='7UD Dons' in t and '200 €' in t; res['1 vérifié sur 3']='1 vérifié sur 3' in t
    pg.screenshot(path=f'{OUT}/declaration.png',full_page=True)
    pg.get_by_title('Modifier ce montant').first.click(); pg.get_by_label('Montant : Versements sur ton PER').fill('2500'); pg.get_by_role('button',name='Valider').click(); pg.wait_for_timeout(200)
    res['montant changé : décoché']='0 fait sur 3' in norm(pg.inner_text('main'))
    pg.get_by_role('button',name='‹ Fiscalité').click(); pg.wait_for_timeout(300)
    res['Fiscalité reprend le montant']=pg.get_by_label('Montant versé : PER').input_value()=='2500' and pg.get_by_label('Montant versé : Dons aide aux personnes').input_value()=='200'
    # Printemps suivant : la nouvelle année est créée au lancement, la page s'ouvre sur l'année passée
    ny=int(y)+1; pg.wait_for_timeout(500); data=json.dumps(full(pg)); p2=b.new_context(viewport={'width':1440,'height':900}).new_page(); p2.on('pageerror',lambda e: errs.append(str(e)[:300]))
    p2.clock.set_fixed_time(f'{ny}-04-15T10:00:00'); p2.goto('http://localhost:5173/'); p2.wait_for_timeout(500); p2.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",data); p2.reload(); p2.wait_for_timeout(1200)
    p2.get_by_role('button',name='Fiscalité').first.click(); p2.wait_for_timeout(500)
    res['avril : versements remis à zéro']=p2.get_by_label('Montant versé : PER').input_value()=='' and p2.get_by_label('Revenu net imposable de l’année').input_value()=='45000'
    p2.get_by_role('button',name='Préparer ma déclaration').click(); p2.wait_for_timeout(300); t=norm(p2.inner_text('main'))
    res['avril : année passée']=f'Revenus de {y}, à déclarer' in t and '2 500 €' in t and '330 €' in t
    p2.get_by_role('button',name='Versements sur ton PER : copier le montant').click(); p2.wait_for_timeout(500)
    ys=full(p2)['years']; res['coche rangée dans l’année passée']=ys[y]['taxProfile']['declared'].get('per')==2500 and not ys[str(ny)]['taxProfile'].get('declared')
    p2.get_by_role('radio',name=f'Revenus {ny}').click(); p2.wait_for_timeout(200); res['autre année']=f'Revenus de {ny}' in norm(p2.inner_text('main'))
    pg.get_by_role('button',name='Préparer ma déclaration').click(); pg.set_viewport_size({'width':820,'height':900}); pg.wait_for_timeout(300)
    res['fenêtre étroite : rien ne dépasse']=pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    pg.screenshot(path=f'{OUT}/declaration_etroite.png',full_page=True)
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
