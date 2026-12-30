import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def st(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    pg.get_by_role('button',name='Réglages').first.click(); pg.wait_for_timeout(600)
    tab=lambda n:(pg.get_by_role('tab',name=n).click(),pg.wait_for_timeout(300))
    res['onglets']=[x.inner_text() for x in pg.get_by_role('tab').all()]==['Général','Données et sécurité','Apparence','Taux et frais']
    tab('Données et sécurité'); res['sauvegarde jamais faite']='Aucune sauvegarde pour l’instant' in norm(pg.inner_text('main'))
    tab('Taux et frais'); t=norm(pg.inner_text('main'))
    res['ordre : courtiers, taux, réglages avancés']=t.index('Courtiers et frais')<t.index('Taux et barèmes')<t.index('Réglages avancés')
    res['courtiers : résumé et utilisation']='1,99 € jusqu’à 500 €, puis 0,6 %' in t and 'PEA' in t
    # nouveau courtier
    pg.get_by_role('button',name='+ Ajouter un courtier').click(); pg.wait_for_timeout(200)
    pg.get_by_label('Nom').fill('Fortuneo — test'); pg.get_by_label('Frais fixes par ordre (€)').fill('1,95'); pg.get_by_label('Jusqu’à (€ d’ordre)').fill('500'); pg.get_by_label('Au-delà, % du montant').fill('0,35'); pg.wait_for_timeout(200)
    res['aperçu frais 1,95 / 3,50 / 17,50']='300 € → 1,95 €' in norm(pg.inner_text('body')) and '1 000 € → 3,50 €' in norm(pg.inner_text('body')) and '5 000 € → 17,50 €' in norm(pg.inner_text('body'))
    pg.get_by_role('button',name='Enregistrer').click(); pg.wait_for_timeout(300)
    s=st(pg,y); prof=[v for v in s['brokerFeeProfiles'].values() if v['name']=='Fortuneo — test']
    res['courtier enregistré']=len(prof)==1 and prof[0]['tiers'][0]=={'upTo':500,'fixedFee':1.95,'pctAfter':0.35}
    # supprimer (non utilisé)
    pg.get_by_role('button',name='Plus d’actions pour Fortuneo — test').click(); pg.get_by_role('menuitem',name='Supprimer').click(); pg.wait_for_timeout(200)
    res['courtier supprimé']=not any(v['name']=='Fortuneo — test' for v in st(pg,y)['brokerFeeProfiles'].values())
    pg.get_by_role('button',name='Plus d’actions pour BoursoBank — Découverte').click()
    res['courtier utilisé : pas de suppression']=pg.get_by_role('menuitem',name='Supprimer').count()==0
    pg.keyboard.press('Escape')
    # rappel
    tab('Données et sécurité')
    pg.get_by_role('combobox').filter(has_text='tous les 30 jours').select_option('7'); pg.wait_for_timeout(200)
    res['rappel 7 jours enregistré']=pg.evaluate("localStorage.getItem('noobtrack-backup-remind-days')")=='7'
    # sauvegarde
    with pg.expect_download() as dl: pg.get_by_role('button',name='Sauvegarder maintenant').first.click()
    res['sauvegarde téléchargée']=dl.value.suggested_filename.endswith('.json') and 'Dernière sauvegarde aujourd’hui' in norm(pg.inner_text('main'))
    # csv
    with pg.expect_download() as dl: pg.get_by_role('button',name='Exporter les opérations en tableur (.csv)').click()
    path=dl.value.path(); raw=open(path,'rb').read().decode('utf-8-sig')
    res['csv : en-tête + 9 opérations']=raw.startswith('Date;Compte;Type') and len(raw.split('\r\n'))==1+8+1
    # objectif
    # l'ancien « Objectif d'épargne de l'année » n'était lu nulle part : remplacé par un renvoi vers la carte Objectif
    res['données : phrase utile (plus de renvoi vers l’objectif)']=pg.get_by_text('Exporte tes opérations pour les garder dans un tableur').is_visible() and pg.get_by_text('Ton objectif se règle').count()==0
    # tout effacer : bouton bloqué tant que pas EFFACER
    pg.get_by_role('button',name='Tout effacer…').click(); pg.wait_for_timeout(200)
    res['effacer protégé']=pg.get_by_role('button',name='Tout effacer',exact=True).is_disabled()
    pg.get_by_role('button',name='Annuler').last.click()
    # avancés
    tab('Taux et frais')
    res['avancés repliés']=not pg.get_by_text('Barème progressif de l\'impôt sur le revenu').is_visible()
    pg.get_by_text('Réglages avancés').click(); pg.wait_for_timeout(200)
    res['avancés dépliés']=pg.get_by_text('Barème progressif de l\'impôt sur le revenu').is_visible()
    pg.get_by_text('Réglages avancés').click(); pg.wait_for_timeout(200)
    h=pg.evaluate("document.getElementById('main-scroll').scrollHeight"); pg.set_viewport_size({'width':1440,'height':h+20}); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/reglages.png')
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
