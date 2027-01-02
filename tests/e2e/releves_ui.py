# Relevé Caisse d'Epargne importé dans le Budget, puis « C'est une dépense ? » pour un virement envoyé. PDF fictif fabriqué ici.
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1440,'height':1000}); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=int(seed(pg)); K=4/3
    at=lambda x,t,s,r=0: f'<div style="position:absolute;top:{t}px;{"right:"+str(794-x*K) if r else "left:"+str(x*K)}px;font:11px Arial;white-space:pre">{s}</div>'
    L=[('03/11','VIR SEPA SOCIETE FICTIVE','+ 2 000,00','SALAIRE OCTOBRE'),('04/11','CB CARREFOUR 12 FACT 031126','- 54,20',''),('05/11','VIR SEPA AGENCE FICTIVE','- 650,00','LOYER NOVEMBRE'),('10/11','PRLV EDF','- 81,00','')]
    h=at(43,30,'COMPTE DE DEPOT')+at(241,30,'N°')+at(252,30,'00000000000')+at(379,30,f'Solde au 01/12/{y}')+at(43,60,'DETAIL DE VOS OPERATIONS')+at(43,80,'COMPTE DE DEPOT')+at(150,80,'- N° 00000000000')
    h+=at(61,100,'DATE')+at(184,104,'DETAIL DES OPERATIONS')+at(512,100,'MONTANT')+at(51,130,f'SOLDE CREDITEUR AU 02/11/{y}')+at(552,130,'+ 1 000,00',1)
    for i,(d,l,a,m) in enumerate(L): h+=at(54,160+40*i,f'{d}/{y}')+at(122,160+40*i,f'{d}/{y}')+at(184,160+40*i,l)+at(552,160+40*i,a,1)+(at(184,174+40*i,m) if m else '')
    h+=at(51,360,f'SOLDE CREDITEUR AU 01/12/{y}')+at(552,360,'+ 2 214,80',1)+at(28,900,"Caisse d'Epargne et de Prévoyance Fictive")
    q=ctx.new_page(); q.set_content(f'<body style="margin:0">{h}</body>'); q.pdf(path='/tmp/releve_ce_fictif.pdf',width='794px',height='1123px'); q.close()
    try:
        pg.get_by_role('button',name='Budget').first.click(); pg.get_by_role('button',name='Importer le relevé du mois').first.click()
        pg.get_by_label('Relevé PDF').set_input_files('/tmp/releve_ce_fictif.pdf'); add=pg.get_by_role('button',name='Ajouter 4 opérations'); add.wait_for()
        t=norm(pg.get_by_role('dialog').inner_text()); res['Caisse d’Epargne reconnue, solde vérifié']='Caisse d’Epargne' in t and 'Solde vérifié : 1 000,00 € → 2 214,80 €' in t
        if len(sys.argv)>1: pg.screenshot(path=sys.argv[1]+'/import-ce.png')
        add.click(); ask=pg.get_by_role('group',name='Virement envoyé à classer'); ask.wait_for()
        hero=lambda: norm(pg.get_by_role('region',name='Budget du mois').inner_text())
        spent=lambda: norm(pg.get_by_role('heading',name='Tes dépenses').locator('..').inner_text())
        res['salaire compté, loyer pas encore']='2 000 €' in hero() and '135,20 €' in spent(); res['le virement envoyé est demandé']='AGENCE FICTIVE, 650,00 €' in norm(ask.inner_text())
        ask.scroll_into_view_if_needed(); pg.get_by_role('dialog').wait_for(state='detached')
        if len(sys.argv)>1: pg.screenshot(path=sys.argv[1]+'/question-virement.png')
        ask.get_by_label('Oui, c’est une dépense').select_option('Loyer'); ask.wait_for(state='detached'); res['loyer compté dans les dépenses']='785,20 €' in spent()
        pg.get_by_role('button',name='Importer le relevé du mois').first.click(); pg.get_by_label('Relevé PDF').set_input_files('/tmp/releve_ce_fictif.pdf'); pg.get_by_role('button',name='Rien de nouveau').wait_for()
        res['deuxième import : rien de nouveau']=len(json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][str(y)]['realOps'])==4
        # Le fichier de la semaine : une opération déjà dans le relevé (écrite autrement) et une nouvelle.
        open('/tmp/ops_fictif.csv','w',encoding='latin-1').write('Date de comptabilisation;Libelle simplifie;Libelle operation;Informations complementaires;Debit;Credit;Date operation\r\n'
            f'03/12/{y};BOULANGERIE;CB BOULANGERIE FICTIVE FACT 021226;;-7,35;;02/12/{y}\r\n04/11/{y};CARREFOUR;CB CARREFOUR FICTIF FACT 031126;;-54,20;;03/11/{y}\r\n')
        # BoursoBank envoie son CSV dans un .zip, avec le solde du compte à la fin de chaque jour.
        import zipfile
        B='"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage\r\n'
        op=lambda d,a,s: f'{y}-12-{d};{y}-12-{d};"CARTE 01/12/26 BOUTIQUE FICTIVE CB*0001";X;Y;Z;{a};;00000000000;"Compte perso";{s};Non\r\n'
        with zipfile.ZipFile('/tmp/ops_fictif.zip','w',zipfile.ZIP_DEFLATED) as z: z.writestr('export-operations.CSV','\ufeff'+B+op('04','-20,00','70.00')+op('03','-10,00','90.00'))
        pg.get_by_role('button',name='Autre fichier').click(); pg.get_by_label('Relevé PDF').set_input_files('/tmp/ops_fictif.zip'); pg.get_by_role('button',name='Ajouter 2 opérations').wait_for()
        res['zip BoursoBank lu, solde vérifié']='Solde vérifié : 100,00 € → 70,00 €' in norm(pg.get_by_role('dialog').inner_text())
        pg.get_by_role('button',name='Autre fichier').click(); pg.get_by_label('Relevé PDF').set_input_files('/tmp/ops_fictif.csv'); add=pg.get_by_role('button',name='Ajouter 1 opération'); add.wait_for()
        t=norm(pg.get_by_role('dialog').inner_text()); res['CSV : doublon reconnu, pas de solde annoncé']='dont 1 déjà importée' in t and 'Solde non vérifié' in t
        if len(sys.argv)>1: pg.screenshot(path=sys.argv[1]+'/import-csv.png')
        more=pg.get_by_role('button',name='L’ajouter quand même'); more.click(); pg.get_by_role('button',name='Ajouter 2 opérations').wait_for(); res['doublon repris à la main']=more.count()==0
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
