# Relevé d'une banque inconnue : lu si le solde tombe juste (banque à nommer), sinon modèle masqué à envoyer. PDF fictifs fabriqués ici, rien n'est envoyé.
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
errs=[]; res={}; norm=lambda t:t.replace('\u202f',' ').replace('\xa0',' ')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300])); pg.set_default_timeout(8000)
    y=int(seed(pg)); at=lambda x,t,s,r=0: f'<div style="position:absolute;top:{t}px;{"right:"+str(794-x) if r else "left:"+str(x)}px;font:11px Arial;white-space:pre">{s}</div>'
    L=[('03/11','VIREMENT RECU SOCIETE FICTIVE',0,'2 000,00'),('04/11','PAIEMENT CARTE CARREFOUR','54,20',0),('10/11','PRELEVEMENT SEPA EDF','81,00',0)]
    def pdf(path,end):
        h=at(50,40,'Banque Inventée')+at(50,70,'Relevé de compte courant')+at(480,70,'Mme Camille Exemple')+at(50,200,'Date')+at(190,200,'Libellé')+at(600,200,'Débit',1)+at(730,200,'Crédit',1)
        h+=at(190,220,f'Ancien solde au 31/10/{y}')+at(730,220,'1 000,00',1)+at(190,345,f'Nouveau solde au 30/11/{y}')+at(730,345,end,1)
        for i,(d,l,a,c) in enumerate(L): h+=at(50,240+20*i,d)+at(190,240+20*i,l)+(at(600,240+20*i,a,1) if a else at(730,240+20*i,c,1))
        q=ctx.new_page(); q.set_content(f'<body style="margin:0">{h}</body>'); q.pdf(path=path,width='794px',height='1123px'); q.close()
    pdf('/tmp/autre_lu.pdf','2 864,80'); pdf('/tmp/autre_non_lu.pdf','2 864,81')
    sent=[]; answer={'ok':False}
    def post(r): sent.append(json.loads(r.request.post_data)); r.fulfill(status=200,content_type='application/json',body=json.dumps(answer))
    pg.route('**/api/modele-banque',post); shot=lambda n: len(sys.argv)>1 and (pg.wait_for_timeout(400),pg.screenshot(path=f'{sys.argv[1]}/{n}.png'))
    ops=lambda: [o for o in json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][str(y)].get('realOps',[])]
    try:
        pg.get_by_role('button',name='Budget').first.click(); pg.get_by_role('button',name='Importer le relevé du mois').first.click()
        pg.get_by_label('Relevé PDF').set_input_files('/tmp/autre_lu.pdf'); add=pg.get_by_role('button',name='Ajouter 3 opérations'); add.wait_for(); name=pg.get_by_placeholder('Nom de ta banque')
        res['banque inconnue lue, solde vérifié']='Solde vérifié : 1 000,00 € → 2 864,80 €' in norm(pg.get_by_role('dialog').inner_text()); res['sans nom de banque : pas d’ajout']=add.is_disabled()
        name.fill('Banque Inventée'); shot('banque-inconnue-lue'); add.click(); pg.get_by_role('dialog').wait_for(state='detached')
        pg.wait_for_function("(y)=>(JSON.parse(localStorage.getItem('fin-tracker-v2')).years[y].realOps||[]).length===3",arg=str(y)); res['opérations rangées sous ce nom']={o['bank'] for o in ops()}=={'Banque Inventée'}
        pg.get_by_role('button',name='Importer le relevé du mois').first.click(); pg.get_by_label('Relevé PDF').set_input_files('/tmp/autre_lu.pdf'); name.fill('banque inventee'); pg.get_by_role('button',name='Rien de nouveau').wait_for(); res['deuxième import, nom écrit autrement : rien de nouveau']=True
        pg.get_by_role('button',name='Autre fichier').click(); pg.get_by_label('Relevé PDF').set_input_files('/tmp/autre_non_lu.pdf'); view=pg.get_by_role('group',name='Modèle masqué'); view.wait_for()
        t=norm(view.text_content()); res['modèle : en-têtes gardés, rien de personnel']='Débit' in t and 'Ancien solde' in t and not any(w in t for w in ('Camille','CARREFOUR','Inventée','54,20','2 864'))
        go=pg.get_by_role('button',name='Envoyer',exact=True); res['rien ne part tout seul']=not sent and go.is_disabled()
        name.fill('Banque Inventée'); shot('banque-inconnue-modele'); go.click(); pg.get_by_role('alert').wait_for(); res['échec dit clairement']='pas marché' in pg.get_by_role('alert').inner_text()
        answer['ok']=True; go.click(); pg.get_by_text('Envoyé, merci.').wait_for(); shot('banque-inconnue-envoye')
        res['envoyé : nom et modèle seulement']=set(sent[-1])=={'bank','model'} and sent[-1]['bank']=='Banque Inventée' and len(ops())==3
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ',k)
    for e in errs: print(e)
    b.close()
