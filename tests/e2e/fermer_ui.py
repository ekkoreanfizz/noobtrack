"""Investissements : « Fermer ce compte » vers deux livrets, « Comptes fermés », puis « Rouvrir ». Données inventées."""
import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True)
errs=[]; res={}
norm=lambda t:' '.join(t.replace('\u202f',' ').replace('\xa0',' ').split())
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/opt/pw-browsers/chromium'),args=['--no-sandbox']); pg=b.new_page(viewport={'width':1440,'height':900}); pg.set_default_timeout(15000)
    pg.on('pageerror',lambda e: errs.append(str(e)[:200])); y=seed(pg)
    state=lambda: json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))
    st=state(); s=st['years'][y]; s['savingsAccounts'][0]['balance']=14000; s['brokerEnvelopes'][0]['openedOn']='2019-03-12'
    s['brokerEnvelopes'].append({'id':'cto1','name':'CTO','kind':'CTO','cash':350,'brokerId':'boursobank_decouverte'})
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)",json.dumps(st)); pg.reload()
    def invest(): pg.get_by_role('button',name='Investissements').first.click(); pg.get_by_role('region',name='Tes comptes').wait_for()
    invest(); pg.locator('button[title="Ouvrir PEA et ses lignes"]').click()
    pg.get_by_role('button',name='Réglages du compte').first.click(); pg.get_by_role('button',name='Fermer ce compte').click()
    d=pg.get_by_role('dialog',name='Fermer le compte PEA'); d.wait_for(); t=norm(d.inner_text()); print(t)
    res['total du compte']='12 441,86 €' in t and '8 lignes vendues' in t
    res['estimation après impôt']='Environ 12 392 € après impôt' in t and '18,6 % sur tes gains' in t
    go=d.get_by_role('button',name='Fermer le compte',exact=True); res['bouton bloqué sans montant']=go.is_disabled()
    got=d.get_by_label('Somme reçue'); got.fill('99999'); res['plus que le total : refusé']=go.is_disabled() and 'plus que le total' in d.inner_text()
    got.fill('12 371,40'); t=norm(d.inner_text())
    res['impôt et frais déduits']='Impôt et frais : 70,46 €' in t
    res['plafond du Livret A']='plafond atteint' in t and '3 421,40 €' in t and go.is_disabled()
    d.get_by_label('Montant pour Livret A').fill('10 000'); res['au-dessus du plafond : refusé']='Il ne reste que 8 950,00 €' in norm(d.inner_text()) and go.is_disabled()
    d.get_by_label('Montant pour Livret A').fill('8950'); d.get_by_role('button',name='LDDS').click()
    res['le reste va au LDDS']=norm(d.get_by_label('Montant pour LDDS').input_value())=='3 421,40' and go.is_enabled()
    d.screenshot(path=f'{OUT}/fermer_fenetre.png')
    d.get_by_role('button',name='Corriger les prix').click(); pr=d.get_by_label('Prix de vente, Veolia'); pr.fill('40'); pg.wait_for_timeout(400)
    res['prix corrigé : total suivi']='12 496,31 €' in norm(d.inner_text()); d.screenshot(path=f'{OUT}/fermer_prix.png'); pr.fill('36,37')
    go.click(); f=pg.get_by_role('region',name='Comptes fermés'); f.wait_for(); t=norm(f.inner_text()); print(t)
    res['compte fermé affiché']='12 371,40 €' in t and '+196,06 €' in t
    res['plus dans les comptes ouverts']=pg.locator('button[title="Ouvrir PEA et ses lignes"]').count()==0
    pg.wait_for_timeout(600); pg.get_by_role('region',name='Tes comptes').screenshot(path=f'{OUT}/fermer_comptes.png')
    f.get_by_role('button',name='Ventes et gains').click(); m=pg.get_by_role('region',name='PEA · ventes et gains'); m.wait_for(); t=norm(m.inner_text())
    res['ventes gardées, sans suppression']='Plus-values réalisées' in t and '17 opérations' in t and m.get_by_role('button',name='Plus d’actions').count()==0
    m.screenshot(path=f'{OUT}/fermer_ventes.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    s=state()['years'][y]; res['livrets crédités']=[a['balance'] for a in s['savingsAccounts']]==[22950,7031.4]
    res['versement programmé arrêté']=not s['dcaSchedules'][0]['active']
    pg.reload(); invest(); pg.get_by_role('button',name='Rouvrir').click(); pg.locator('button[title="Ouvrir PEA et ses lignes"]').wait_for(); pg.wait_for_timeout(800)
    s=state()['years'][y]; res['rouvert : tout est revenu']=[a['balance'] for a in s['savingsAccounts']]==[14000,3610] and len(s['brokerOrders'])==8 and s['brokerEnvelopes'][0]['cash']==2498.08 and s['dcaSchedules'][0]['active']
    # Tous les comptes fermés : la page reste utilisable.
    for n in ('PEA','CTO'):
        pg.locator(f'button[title="Ouvrir {n} et ses lignes"]').click(); pg.get_by_role('button',name='Réglages du compte').first.click(); pg.get_by_role('button',name='Fermer ce compte').click()
        d=pg.get_by_role('dialog'); d.wait_for(); d.get_by_role('button',name='Tout le total' if n=='CTO' else 'Utiliser').click()
        if n=='PEA': d.get_by_role('button',name='LDDS').click()  # Livret A plein ensuite : le LDDS est déjà choisi
        d.get_by_role('button',name='Fermer le compte',exact=True).click(); pg.get_by_role('region',name='Comptes fermés').wait_for(); pg.wait_for_timeout(500)
    res['deux comptes fermés']=pg.get_by_role('button',name='Rouvrir').count()==2 and pg.get_by_role('button',name='+ Ajouter un compte').count()>=1
    pg.screenshot(path=f'{OUT}/fermer_tous.png')
    b.close()
for k,v in res.items(): print('OK ' if v else 'KO ',k)
print('erreurs',errs)
if errs: sys.exit(1)
