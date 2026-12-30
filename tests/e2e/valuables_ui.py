import re
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}
def norm(t): return t.replace(' ',' ').replace('\xa0',' ')
def net(pg): return norm(pg.locator('section[aria-label="Patrimoine net"] .font-display').first.inner_text())
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}, locale='fr-FR')
    pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{}'))
    seed(pg)
    before=net(pg)
    pg.get_by_role('button',name='Objets de valeur').first.click(); pg.get_by_text('Aucun objet pour l’instant').first.wait_for()
    res['page vide : message utile']='Aucun objet pour l’instant' in pg.inner_text('body')
    main=lambda: norm(pg.inner_text('main')); dlg=lambda: pg.get_by_role('dialog'); w=lambda ms=350: pg.wait_for_timeout(ms)
    V=lambda: (lambda st: st['years'][str(st['currentYear'])].get('valuables') or [])(json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")))
    pg.get_by_role('button',name='+ Ajouter un objet').first.click(); w(); d=dlg()
    d.get_by_role('button',name='Ajouter',exact=True).click(); w(200)
    res['nom obligatoire']='Donne un nom' in d.inner_text()
    on=lambda: ' '.join(d.get_by_role('radio',checked=True).all_inner_texts())
    d.get_by_label('Nom').fill('Montre test'); m1=on(); d.get_by_label('Nom').fill('Display Lune scellé'); res['catégorie et type proposés d’après le nom']=(m1,on())==('Montres','Pokémon Display')
    d.get_by_label('Prix payé').click(); pg.keyboard.type('320,50')
    d.get_by_label('Prix aujourd’hui').click(); pg.keyboard.type('540')
    d.get_by_label('Acheté en').fill('2024-03')
    d.get_by_role('button',name='Ajouter',exact=True).click(); w(500); t=main()
    res['objet dans la vitrine']='Display Lune scellé' in t and '540 €' in t and pg.get_by_role('region',name='Pokémon').count()==1
    res['payé avec virgule']='321 €' in t or '320 €' in t
    res['plus-value affichée']='+219 €' in t or '+220 €' in t
    pg.screenshot(path=os.path.join(OUT,'objets.png'))
    # Prix mis à jour dans la fiche de l'objet
    pg.locator('main button[data-glide]').first.click(); w(); e=dlg()
    e.get_by_label('Prix aujourd’hui').click(); pg.keyboard.press('Control+a'); pg.keyboard.type('600')
    res['historique visible']=e.locator('[data-testid="historique-estimations"]').count()==1
    e.get_by_role('button',name='Enregistrer').click(); w(700)
    res['nouvelle estimation']='600 €' in main() and [x['value'] for x in V()[0]['estimates']][-1]==600
    # Patrimoine net de la Vue d'ensemble
    pg.get_by_role('button',name='Vue d’ensemble').first.click(); w(700)
    res['vue d’ensemble : part « Objets de valeur »']='Objets de valeur' in main()
    res['patrimoine net augmenté']=net(pg)!=before
    # Suppression puis annulation
    pg.get_by_role('button',name='Objets de valeur').first.click(); w(500)
    pg.locator('main button[data-glide]').first.click(); w(); dlg().get_by_role('button',name='Supprimer').click(); w()
    dlg().get_by_role('button',name='Supprimer').click(); w(400)
    res['supprimé']='Aucun objet' in main()
    pg.get_by_role('status').get_by_role('button',name='Annuler').click(); w(400)
    res['annuler remet l’objet']='Display Lune' in main()
    # Import d'un tableau Excel (fictif)
    pg.get_by_role('button',name='Importer un tableau').first.click(); pg.wait_for_timeout(300)
    d=pg.get_by_role('dialog')
    d.locator('[data-testid="import-fichier"]').set_input_files(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','logic','fixtures','objets_exemple.xlsx'))
    pg.wait_for_timeout(600)
    res['import : aperçu de 2 lignes']=d.locator('[data-testid="import-apercu"] tbody tr').count()==2
    pg.screenshot(path=os.path.join(OUT,'objets_import.png'))
    d.get_by_role('button',name='Importer 2 lignes').click(); pg.wait_for_timeout(400)
    t=norm(pg.inner_text('body'))
    res['import : objets ajoutés avec quantité']='Coffret test A & B' in t and '×2' in t and '151 €' in t
    res['import : message']='2 lignes ajoutées' in t
    pg.screenshot(path=os.path.join(OUT,'objets_apres_import.png'))
    # Quantité dans le formulaire
    o=lambda n: (pg.get_by_role('button',name=n).filter(has=pg.locator('svg')).first.click(), w())
    o('Coffret test'); dlg().get_by_role('button',name='Modifier l’objet').click(); w()
    f=dlg(); f.get_by_label('Quantité').fill('3'); w(100)
    res['formulaire : total pour 3']='227' in norm(f.inner_text()) or '226' in norm(f.inner_text())
    # Une catégorie à soi
    f.get_by_role('button',name='+ Autre catégorie').click(); f.get_by_label('Nom de la catégorie').fill('Salon'); f.get_by_role('button',name='Enregistrer').click(); w(500)
    res['quantité modifiée']='×3' in main(); res['catégorie à soi']=pg.get_by_role('region',name='Salon').count()==1
    # Liste : tri par colonne
    pg.get_by_role('button',name='Liste',exact=True).click(); w(500)
    names=lambda: [n.strip() for n in pg.locator('tbody tr td:first-child button').all_inner_texts()]
    vals=lambda: [int(norm(x).replace(' ','').replace('€','')) for x in pg.locator('tbody tr td:nth-child(4)').all_inner_texts()]
    col=lambda n: (pg.get_by_role('button',name=n,exact=True).click(), w(600))
    col('Objet'); n1=names(); res['tri : nom A→Z']=n1==sorted(n1,key=lambda x:x.lower()) and len(n1)==3
    moved=pg.evaluate("""async()=>{[...document.querySelectorAll('th button')].find(b=>b.innerText.trim()==='Objet').click();await new Promise(r=>setTimeout(r,60));return [...document.querySelectorAll('tbody tr')].some(x=>x.getAnimations().length)}"""); w(600)
    res['tri : les lignes glissent']=moved; res['tri : nom Z→A (2e clic)']=names()==n1[::-1]
    col('Valeur'); res['tri : valeur décroissante']=vals()==sorted(vals(),reverse=True); v1=vals()
    pg.reload(); w(1000)
    if pg.get_by_role('button',name='Importer un tableau').count()==0: pg.get_by_role('button',name='Objets de valeur').first.click(); w(600)
    res['liste et tri gardés après rechargement']=vals()==v1
    pg.get_by_role('button',name='Vitrine',exact=True).click(); w(500)
    # Catégories et recherche
    g=pg.get_by_role('radiogroup',name='Catégorie affichée'); g.get_by_role('radio',name='Salon').click(); w(500)
    res['filtre : une seule catégorie']=pg.locator('main button[data-glide]').count()==1; g.get_by_role('radio',name='Tout').click(); w(500)
    res['filtre : tout']=pg.locator('main button[data-glide]').count()==3
    s=pg.get_by_label('Chercher un objet'); s.fill('coffret TEST'); w(400); res['recherche']=pg.locator('main button[data-glide]').count()==1; s.fill('zzz'); w(200); res['recherche : rien, dit']='Aucun objet ne correspond' in main(); s.fill(''); w(400)
    pg.screenshot(path=os.path.join(OUT,'objets_vitrine.png'))
    # Les prix à la chaîne
    n0=[len(x['estimates']) for x in V()]; pg.get_by_role('button',name='Mettre à jour les prix').click(); w(); d=dlg(); first=norm(d.locator('h3').inner_text())
    res['prix : 1 sur 3']='1 sur 3' in d.inner_text(); pg.keyboard.type('700'); pg.keyboard.press('Enter'); w(400)
    res['prix : le suivant arrive']='2 sur 3' in d.inner_text() and norm(d.locator('h3').inner_text())!=first
    d.get_by_role('button',name='Précédent').click(); w(400); res['prix : retour, montant gardé']=d.get_by_label('Prix aujourd’hui').input_value()=='700'
    pg.keyboard.press('Enter'); w(400); d.get_by_role('button',name='Pas changé').click(); w(400); d.get_by_role('button',name='Terminer maintenant').click(); w(400)
    res['prix : bilan avant d’écrire']='2 objets vus' in d.inner_text() and [len(x['estimates']) for x in V()]==n0
    pg.screenshot(path=os.path.join(OUT,'objets_prix.png')); d.get_by_role('button',name='Enregistrer').click(); w(500)
    res['prix : enregistrés']=any(x['estimates'][-1]['value']==700 for x in V()) and 'Prix enregistrés' in pg.inner_text('body')
    pg.get_by_role('status').get_by_role('button',name='Annuler').click(); w(400); res['prix : annulés']=not any(x['estimates'][-1]['value']==700 for x in V())
    # Un autre objet Pokémon, rangé à la main : même catégorie, un type de plus
    pg.get_by_role('button',name='+ Ajouter un objet').first.click(); w(); d=dlg(); d.get_by_label('Nom').fill('Hibou brillant'); a=on(); d.get_by_role('radio',name='Pokémon').click(); d.get_by_role('radio',name='Cartes').click(); b1=on()
    d.get_by_label('Prix aujourd’hui').fill('45'); d.get_by_role('button',name='Ajouter',exact=True).click(); w(500); r=pg.get_by_role('region',name='Pokémon'); t=norm(r.inner_text())
    res['rangé à la main dans Pokémon']=(a,b1)==('Autres','Pokémon Cartes') and r.count()==1 and 'Displays' in t and 'Cartes' in t and 'Hibou brillant' in t
    res['total de la catégorie']=int(re.sub(r'\D','',norm(r.locator('h2 + span').inner_text()).split('€')[0]))==round(sum(x['estimates'][-1]['value']*x.get('quantity',1) for x in V() if x.get('shelf')!='Salon' and x['name'] in t))
    pg.locator('main button[data-glide]').filter(has_text='Hibou').click(); w(); res['fiche : catégorie et type']='Pokémon · Cartes' in norm(dlg().inner_text())
    dlg().get_by_role('button',name='Modifier l’objet').click(); w(); d=dlg(); res['modifier : choix retrouvé']=on()=='Pokémon Cartes'; pg.screenshot(path=os.path.join(OUT,'objets_formulaire.png')); pg.keyboard.press('Escape'); w()
    res['aucune erreur']=not errs
for k,v in res.items(): print('OK' if v else 'KO',k)
if errs: print(errs[:3])
