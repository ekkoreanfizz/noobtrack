import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def st(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    # ancienne saisie : le capital tapé est gardé
    s=st(pg,y); a=s['realEstateAssets'][0]
    res['ancienne saisie gardée + point de départ']=a['remainingCredit']==168713 and a.get('creditCheckpoint',{}).get('value')==168713
    main=lambda: norm(pg.inner_text('main')); dlg=lambda: pg.get_by_role('dialog'); w=lambda ms=350: pg.wait_for_timeout(ms); A=lambda: st(pg,y)['realEstateAssets']
    pg.get_by_role('button',name='Immobilier').first.click(); d=pg.get_by_role('region',name='Détail de Appartement'); d.wait_for(); w(600); t=main()
    res['bandeau : à toi 95 287 €']='À toi, crédits déduits\n95 287 €' in t and '264 000 €' in t and '168 713 €' in t
    res['bien : part et reste']='36 % à toi, 168 713 € à rembourser' in t and pg.get_by_role('img',name='36 % à toi').count()==1
    res['par mois −949,87 €']='Au total\n−949,87 €' in norm(d.inner_text())
    res['payé et plus-value']='Payé 230 000 € en mai 2022, soit +34 000 €' in t
    res['crédit : 1,5 %, fin mai 2047']='1,5 %' in norm(d.inner_text()) and 'mai 2047' in d.inner_text()
    # année par année
    r=pg.get_by_role('slider',name='Année'); r.fill('9'); w(100); res['curseur : 2035']='En 2035, ' in main() and 'si les prix ne bougent pas' in main(); r.fill('0')
    # valeur changée sur place, le bouton répond
    pg.get_by_label('Valeur estimée').fill('270 000'); pg.get_by_role('button',name='Mettre à jour').click(); w(150); res['valeur : le bouton confirme']='À jour' in d.inner_text(); w(1700)
    res['valeur : enregistrée et datée']=A()[0]['estimatedValue']==270000 and bool(A()[0].get('valueDate')) and 'Mettre à jour' in d.inner_text()
    pg.get_by_label('Valeur estimée').fill('264000'); pg.keyboard.press('Enter'); w(); res['valeur : touche Entrée']=A()[0]['estimatedValue']==264000
    # modifier : retirer la correction → calcul
    d.get_by_role('button',name='Modifier').click(); w()
    res['formulaire : durée en années']=pg.get_by_label('Durée').input_value()=='25'
    pg.get_by_label('Corriger avec mon tableau d’amortissement').uncheck(); w(100)
    res['aperçu calculé 168 713,54 €']='168 713,54 €' in norm(dlg().inner_text())
    dlg().get_by_role('button',name='Enregistrer').click(); w(200); res['bouton Enregistrer : confirme sur place']=pg.locator('[data-saved]').count()==1; w(1400); res['… puis s’efface']=pg.locator('[data-saved]').count()==0
    a=A()[0]; res['valeur synchronisée pour le reste de l’appli']=abs(a['remainingCredit']-168713.54)<0.01 and 'creditCheckpoint' not in a and a.get('loanStart')=='2022-05'
    pg.screenshot(path=f'{OUT}/immo.png',full_page=True)
    menu=lambda n,x: (pg.get_by_role('button',name=f'Plus d’actions pour {n}').click(), pg.get_by_role('menuitem',name=x).click(), w())
    # correction
    menu('Appartement','Corriger le capital restant dû'); pg.get_by_label('Capital restant dû',exact=False).last.fill('170 000'); dlg().get_by_role('button',name='Enregistrer').click(); w()
    res['correction : 170 000 €']='Reste 170 000 €' in norm(d.inner_text()) and d.get_by_title('D’après ton tableau au 01/12/2026').count()==1
    # rachat de prêt
    d.get_by_role('button',name='Voir le crédit').click(); w(500); res['Voir le crédit : ouvre Crédits']='repris de ta page Immobilier' in main()
    pg.get_by_role('button',name='Mon prêt change').click(); w(); q=lambda: norm(dlg().inner_text())
    res['rachat : pénalités au maximum légal']=norm(pg.get_by_label('Pénalités de départ').input_value())=='1 275' and 'maximum légal' in q()
    res['rachat : rien sans taux']=dlg().get_by_role('button',name='Enregistrer ce prêt').is_disabled()
    left=pg.get_by_label('Durée restante').input_value(); pg.get_by_label('Nouveau taux').fill('0,9'); pg.get_by_label('Garantie').fill('1000'); pg.get_by_label('Frais de dossier').fill('500'); w()
    res['rachat : gain et frais rattrapés']='Tu gagnes, frais compris' in q() and 'Frais de 2 775 € rattrapés en' in q() and 'Mensualité' in q()
    pg.get_by_label('Nouveau taux').fill('3'); w(100); res['rachat : perte dite']='Tu perds, frais compris' in q() and 'jamais rattrapés' in q()
    pg.get_by_role('radio',name='Renégociation').click(); w(100); res['renégociation : ses frais, taux gardé']=pg.get_by_label('Frais d’avenant').count()==1 and pg.get_by_label('Garantie').count()==0 and pg.get_by_label('Nouveau taux').input_value()=='3'
    pg.get_by_role('radio',name='Rachat').click(); pg.get_by_label('Nouveau taux').fill('0,9'); pg.get_by_label('Ajouter les frais au prêt').check(); w()
    pg.screenshot(path=f'{OUT}/immo_pret.png'); dlg().get_by_role('button',name='Enregistrer ce prêt').click(); w(500)
    a=A()[0]; res['rachat : frais ajoutés, passé gardé']=abs(a['remainingCredit']-172775)<0.01 and a['loanRate']==0.9 and len(a['pastLoans'])==1 and a['pastLoans'][0]['loanRate']==1.5 and str(a['loanDurationMonths'])==left
    res['rachat : les deux taux dans Crédits']='Avant le rachat' in main() and '1,5 %' in main() and '0,9 %' in main()
    pg.get_by_role('button',name='Échéancier').click(); w(); res['échéancier : tous les mois']='55 / ' in q() and 'Fin du crédit' in q(); pg.keyboard.press('Escape'); w()
    menu('Appartement','Retirer le dernier changement de prêt'); a=A()[0]; res['rachat retiré : comme avant']=a['loanRate']==1.5 and a['remainingCredit']==170000 and not a.get('pastLoans')
    pg.get_by_role('status').get_by_role('button',name='Annuler').click(); w(300); res['rachat retiré puis annulé']=len(A()[0].get('pastLoans') or [])==1; menu('Appartement','Retirer le dernier changement de prêt')
    pg.get_by_role('button',name='Immobilier').first.click(); w(500)
    # nouveau bien locatif sans crédit, en trois étapes
    add=lambda: (pg.get_by_role('button',name='+ Ajouter un bien').first.click(), w()); nxt=lambda: (dlg().get_by_role('button',name='Continuer').click(), w())
    add(); dlg().get_by_role('button',name='Investissement locatif').click(); w()
    pg.get_by_label('Nom').fill('Studio'); pg.get_by_label('Prix d’achat').fill('100000'); res['ajout : valeur = prix tant qu’elle n’est pas touchée']=pg.get_by_label('Valeur aujourd’hui').input_value()=='100000'
    pg.get_by_label('Valeur aujourd’hui').fill('120000'); pg.get_by_label('Prix d’achat').fill('100001'); res['ajout : valeur tapée gardée']=pg.get_by_label('Valeur aujourd’hui').input_value()=='120000'; pg.get_by_label('Prix d’achat').fill('100000')
    pg.get_by_label('Loyer par mois').fill('550'); pg.get_by_label('Charges par mois').fill('40'); nxt()
    dlg().get_by_role('button',name='Ajouter le bien').click(); w(600)
    s2=pg.get_by_role('region',name='Détail de Studio'); res['locatif : +510,00 € par mois']='Au total\n+510,00 €' in norm(s2.inner_text()) and 'Entièrement à toi' in main()
    # crédit incomplet refusé, retour gardé
    add(); dlg().get_by_role('button',name='Résidence secondaire').click(); w(); nxt(); res['prix demandé']='Indique le prix d’achat' in norm(dlg().inner_text())
    pg.get_by_label('Prix d’achat').fill('1000'); nxt(); pg.get_by_label('Acheté avec un crédit').check(); dlg().get_by_role('button',name='Ajouter le bien').click(); w(150)
    res['crédit incomplet refusé']='indique au moins le montant emprunté' in norm(dlg().inner_text())
    dlg().get_by_role('button',name='Retour').click(); w(); res['retour : rien de perdu']=pg.get_by_label('Prix d’achat').input_value()=='1000'; pg.keyboard.press('Escape'); w()
    # suppression + annuler
    menu('Studio','Supprimer le bien'); dlg().get_by_role('button',name='Supprimer',exact=True).click(); w(300)
    res['supprimé']=len(A())==1
    pg.get_by_role('status').get_by_role('button',name='Annuler').click(); w(300)
    res['annulé']=len(A())==2
    pg.get_by_role('button',name='Budget').first.click(); w(500); t=main()
    res['budget : loyer Studio et crédit']='Loyer Studio' in t and 'Crédit Appartement' in t
    pg.get_by_role('button',name='Immobilier').first.click(); w()
    pg.set_viewport_size({'width':390,'height':844}); w(); pg.screenshot(path=f'{OUT}/immo_mobile.png')
    res['aucune erreur']=not errs
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
