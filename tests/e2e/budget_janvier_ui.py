# En janvier, décembre reste lisible : le relevé s'importe une fois le mois terminé. Relevé PDF fictif fabriqué ici.
import json,os,sys,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1440,'height':1000}); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=int(seed(pg)); D=f'12/{y}'
    at=lambda x,t,s,right=False: f'<div style="position:absolute;top:{t}px;{"right:"+str(794-x) if right else "left:"+str(x)}px;font:11px Arial;white-space:nowrap">{s}</div>'
    L=[(f'02/{D}','CARTE 01/12/26 CARREFOUR CB*0001','54,20',0),(f'05/{D}','PRLV SEPA EDF CLIENTS PARTICULIERS','81,00',0),(f'28/{D}','VIR SOCIETE FICTIVE','3 000,00',1)]
    h=at(60,30,'BOURSOBANK')+at(60,50,f'Extrait de votre compte du 01/{D} au 31/{D}')+at(60,70,'MOUVEMENTS EN EUR')+at(560,95,'Débit',True)+at(700,95,'Crédit',True)+at(200,120,f'SOLDE AU : 30/11/{y}')+at(700,120,'1 000,00',True)
    for i,(d,l,a,c) in enumerate(L): h+=at(40,145+20*i,d)+at(130,145+20*i,l)+at(700 if c else 560,145+20*i,a,True)
    h+=at(200,230,'Nouveau solde en EUR :')+at(700,230,'3 864,80',True)
    q=ctx.new_page(); q.set_content(f'<body style="margin:0">{h}</body>'); q.pdf(path='/tmp/releve_fictif.pdf',width='794px',height='1123px'); q.close()
    pg.clock.install(time=datetime.datetime(y+1,1,4,10,0)); pg.reload(); pg.wait_for_timeout(2500)
    try:
        nav=lambda: pg.get_by_role('button',name='Budget').first.click()
        nav(); pg.wait_for_timeout(900); hero=pg.get_by_role('region',name='Budget du mois'); t=lambda: norm(hero.inner_text())
        res['ouverture en janvier']=f'Janvier {y+1}' in t()
        pg.get_by_role('button',name='Importer le relevé du mois').click(); pg.get_by_label('Relevé PDF').set_input_files('/tmp/releve_fictif.pdf'); pg.get_by_role('button',name='Ajouter 3 opérations').click(); pg.wait_for_timeout(700)
        res['après l’import : décembre ouvert']=f'Décembre {y}' in t()
        body=lambda: norm(pg.locator('main').inner_text())
        res['dépenses de décembre lues']='135 €' in t() and '81,00 €' in body() and 'Dépensé en décembre' in t() and 'C’est un revenu ?' in t()
        pg.get_by_role('button',name='Oui, le compter').click(); pg.wait_for_timeout(400); res['salaire compté : ce qu’il est resté']='Ce qu’il t’est resté en décembre' in t() and '2 865 €' in t()
        pg.get_by_role('button',name='Mes montants prévus',exact=True).click(); pg.wait_for_timeout(500)
        pg.get_by_label('Montant Électricité').fill('95'); pg.wait_for_timeout(400)
        st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
        has=lambda l: any(e['amount']==95 for e in l)
        res['modif de décembre : reprise en janvier, pas en novembre']=has(st['years'][str(y)]['budgetExpenses']) and has(st['years'][str(y+1)]['budgetExpenses']) and not has(st['years'][str(y)]['budgetMonths']['10']['budgetExpenses']) and not st['years'][str(y+1)].get('budgetMonths')
        res['relevé rangé dans l’année en cours']=len(st['years'][str(y+1)]['realOps'])==3
        pg.get_by_role('button',name='Mois suivant').click(); pg.wait_for_timeout(300); res['mois suivant : janvier']=f'Janvier {y+1}' in t()
        pg.get_by_role('button',name='Mois précédent').click(); pg.wait_for_timeout(300); res['mois précédent : décembre']=f'Décembre {y}' in t()
        for _ in range(11): pg.get_by_role('button',name='Mois précédent').click(); pg.wait_for_timeout(60)
        res['pas avant la première année']=f'Janvier {y}' in t() and pg.get_by_role('button',name='Mois précédent').is_disabled()
        pg.get_by_role('button',name='Vue d’ensemble').first.click(); pg.wait_for_timeout(500); nav(); pg.wait_for_timeout(700); res['la page rouvre sur décembre']=f'Décembre {y}' in t()
        pg.evaluate("window.dispatchEvent(new CustomEvent('noobtrack:quick-action',{detail:'expense',cancelable:true}))"); pg.wait_for_timeout(500)
        res['ajouter une dépense : mois en cours']=f'Janvier {y+1}' in t() and pg.get_by_placeholder('Ex. Courses').count()>=1
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
