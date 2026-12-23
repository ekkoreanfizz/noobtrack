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
    pg.get_by_role('button',name='Immobilier').first.click(); pg.wait_for_timeout(600)
    t=norm(pg.inner_text('main'))
    res['en-tête net 95 287 €']='95 287 €' in t and 'Valeur estimée\n264 000 €' in t and 'Reste à rembourser\n168 713 €' in t
    res['coût mensuel 949,87 €']='949,87 €' in t
    res['plus-value +34 000 €']='+34 000 €' in t
    # modifier : début du crédit, retirer la correction → calcul
    pg.get_by_role('button',name='Modifier').first.click(); pg.wait_for_timeout(300)
    res['formulaire : durée en années']=pg.get_by_label('Durée (années)').input_value()=='25'
    pg.get_by_label('Corriger avec mon tableau d’amortissement').uncheck(); pg.wait_for_timeout(100)
    res['aperçu calculé 168 713,54 €']='168 713,54 €' in norm(pg.inner_text('body'))
    pg.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('main'))
    res['crédit : 15,6 % remboursé, fin mai 2047']='15,6 % remboursé' in t and 'mai 2047' in t and 'calculé au 1ᵉʳ décembre 2026' in t
    s=st(pg,y); a=s['realEstateAssets'][0]
    res['valeur synchronisée pour le reste de l’appli']=abs(a['remainingCredit']-168713.54)<0.01 and 'creditCheckpoint' not in a and a.get('loanStart')=='2022-05'
    pg.screenshot(path=f'{OUT}/immo.png',full_page=True)
    # correction
    pg.get_by_role('button',name='Plus d’actions pour Appartement').click(); pg.get_by_role('menuitem',name='Corriger le capital restant dû').click(); pg.wait_for_timeout(300)
    pg.get_by_label('Capital restant dû (€)').fill('170 000'); pg.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['correction : 170 000 € d’après le tableau']='170 000 €' in t and 'd’après ton tableau au 01/12/2026' in t
    # nouveau bien locatif sans crédit
    pg.get_by_role('button',name='+ Ajouter un bien').first.click(); pg.wait_for_timeout(200)
    pg.get_by_label('Nom').fill('Studio'); pg.get_by_label('Type').select_option('Investissement locatif')
    pg.get_by_label('Valeur estimée aujourd’hui (€)').fill('120000'); pg.get_by_label('Prix d’achat (€)').fill('100000')
    pg.get_by_label('Loyer mensuel perçu (€)').fill('550'); pg.get_by_label('Charges par mois (€)').fill('40')
    pg.get_by_role('button',name='Ajouter le bien').click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['locatif : cash-flow +510,00 €']='Cash-flow mensuel' in t and '+510,00 €' in t
    # crédit incomplet refusé
    pg.get_by_role('button',name='+ Ajouter un bien').first.click(); pg.get_by_label('Nom').fill('X'); pg.get_by_label('Valeur estimée aujourd’hui (€)').fill('1000')
    pg.get_by_label('Acheté avec un crédit').check(); pg.get_by_role('button',name='Ajouter le bien').click(); pg.wait_for_timeout(200)
    res['crédit incomplet refusé']='indique au moins le montant emprunté' in norm(pg.inner_text('body'))
    pg.get_by_role('button',name='Annuler').last.click(); pg.wait_for_timeout(200)
    # suppression + annuler
    pg.get_by_role('button',name='Plus d’actions pour Studio').click(); pg.get_by_role('menuitem',name='Supprimer le bien').click(); pg.get_by_role('button',name='Supprimer',exact=True).click(); pg.wait_for_timeout(200)
    res['supprimé']=len(st(pg,y)['realEstateAssets'])==1
    pg.get_by_role('button',name='Annuler').click(); pg.wait_for_timeout(200)
    res['annulé']=len(st(pg,y)['realEstateAssets'])==2
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['budget : loyer Studio et crédit']='Loyer Studio' in t and 'Crédit Appartement' in t
    pg.get_by_role('button',name='Immobilier').first.click(); pg.wait_for_timeout(300)
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/immo_mobile.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
