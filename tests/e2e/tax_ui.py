import json,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); os.makedirs(OUT,exist_ok=True); res={}; errs=[]
def norm(t): return ' '.join(t.replace(' ',' ').replace('\xa0',' ').split())
def st(pg,y): return json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')"))['years'][y]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    y=seed(pg)
    pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(500)
    t=norm(pg.inner_text('main'))
    res['vide : rien d’inventé']='Indique ton revenu net imposable' in t
    pg.get_by_label('Revenu net imposable de l’année').fill('45000')
    pg.get_by_label('Montant versé : PER').fill('4000'); pg.get_by_label('Montant versé : Dons aide aux personnes').fill('500'); pg.get_by_label('Montant versé : Autres dons').fill('300'); pg.wait_for_timeout(300)
    pg.locator('summary').filter(has_text='Bon à savoir').click(); pg.wait_for_timeout(200)
    t=norm(pg.inner_text('main'))
    for k,v in {'impôt 3 329 €':'3 329 €','−1 773 € grâce au PER et aux dons':'−1 773 € grâce au PER et aux dons','TMI 30 %':'Tranche la plus haute 30 %','taux moyen 7,4 %':'7,4 %',
                'tranches':'18 375 € 2 021 € d’impôt','tranche 30':'10 270 € 3 081 € d’impôt','PER plafond estimé 4 710':'plafond 2026 : 4 710 € (estimé) · encore 710 €','économie PER 1 200':'1 200 €',
                'placements : PEA sans date':'Indique sa date d’ouverture (1er versement) dans Investissements','revue livrets':'Les intérêts du Livret A et du LDDS ne paient ni impôt',
                'revue AV':'abattement annuel de 4 600 €','bandeau verse':'Tu verses 4 800 € · impôt en moins 1 773 €','barème 2027':'Barème 2027 en vigueur','PER : plafond expliqué':'4 710 € : le minimum légal, car 10 % de ton revenu 2026 après frais font 4 050 €','PER conseillé, limité par le plafond':'Montant conseillé? 710 € par mois Avant le 31 décembre : 710 € de plus en 2026, environ 213 € d’impôt en moins. C’est ton plafond'}.items():
        res[k]=v in t
    pg.screenshot(path=f'{OUT}/fiscalite.png',full_page=True)
    # impôt déjà à 0 € : dit en mots, pas « 0 € » d'économie ; le PER seul peut aussi l'annuler
    inc=pg.get_by_label('Revenu net imposable de l’année')
    inc.fill('19000'); pg.wait_for_timeout(300); t=norm(pg.inner_text('main'))
    res['impôt à 0 € : seuil et raison']='Tu n’as pas d’impôt à payer.' in t and 'impôt à partir d’environ 19 970 €' in t and '67 € d’impôt' in t and 'PER et dons : rien à gagner cette année' in t and 'Économie d’impôt' not in t and 'coûte vraiment' not in t
    res['LEP proposé, frais réels non']='Le LEP, le livret pour les revenus modestes' in t and 'Frais réels' not in t
    pg.get_by_role('button',name='Essayer quand même un montant').click(); pg.wait_for_timeout(200); res['essayer quand même']=norm(pg.inner_text('main')).count('Ton impôt est déjà à 0 € : rien à économiser.')==2
    pg.screenshot(path=f'{OUT}/fiscalite_zero.png')
    inc.fill('21000'); pg.wait_for_timeout(300); t=norm(pg.inner_text('main'))
    res['PER qui ramène à 0 €']='Ton PER ramène déjà ton impôt à 0 €' in t and t.count('Économie d’impôt')==2
    inc.fill('45000'); pg.wait_for_timeout(300)
    # un seul mois saisi à la place de l'année
    inc.fill('3000'); pg.get_by_role('button',name='Non, c’est par mois').click(); pg.wait_for_timeout(200)
    res['un mois saisi : compté 12 fois']='Soit 36 000 € sur 12 mois' in norm(pg.inner_text('main')) and st(pg,y)['taxProfile']['income']==36000
    pg.get_by_role('radio',name='Revenu par an').click(); res['retour à l’année']=inc.input_value()=='36000'; inc.fill('45000'); pg.wait_for_timeout(300)
    # PER par mois : compté 12 fois, avec ce qui dépasse le plafond
    per=pg.get_by_label('Montant versé : PER'); per.fill('450'); pg.get_by_role('button',name='Non, c’est par mois').click(); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['PER par mois : plafond dépassé']='Soit 5 400 € sur 12 mois' in t and 'dépassé de 690 €' in t and '690 € dépassent ton plafond' in t and st(pg,y)['taxProfile']['perPayment']==5400
    pg.get_by_role('radio',name='PER par an').click(); res['PER : retour à l’année']=per.input_value()=='5400'; per.fill('4000'); pg.wait_for_timeout(200)
    # trajets et frais réels : 25 km, 220 jours, 5 CV = 11 000 km, 5 322 € ; plus que les 4 500 € automatiques
    for k,v in (('Km, aller simple','25'),('Jours par an','220')): pg.get_by_label(k,exact=True).fill(v)
    res['frais réels : voiture demandée']='Choisis les chevaux fiscaux' in norm(pg.inner_text('main'))
    pg.get_by_label('Chevaux fiscaux',exact=True).select_option('5'); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['frais réels meilleurs']='Déclare tes frais réels. Ils font 5 322 €, contre 4 500 € automatiques.' in t and '247 €' in t and 'aux frais réels, au PER et aux dons' in t
    pg.get_by_label('Remboursé, € par an').fill('1000'); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['remboursés par l’employeur : garder les 10 %']='Garde les 10 %. Tes frais font 4 322 €' in t and '−1 773 € grâce au PER et aux dons' in t
    pg.get_by_label('Km, aller simple',exact=True).fill(''); pg.get_by_label('Remboursé, € par an').fill(''); pg.wait_for_timeout(200)
    # crédits d'impôt : la moitié de l'aide à domicile, la garde demande un enfant, 66 % de la cotisation (1 % du salaire au plus)
    pg.get_by_label('Montant payé : Aide à domicile').fill('1200'); pg.get_by_label('Montant payé : Cotisation syndicale').fill('100'); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['aide à domicile et syndicat']='Rendu par les impôts 666 €' in t and 'au PER, aux dons et aux crédits d’impôt' in t and '−2 439 €' in t and 'Indique d’abord tes enfants' in t
    inc.fill('19000'); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['rendu même sans impôt']='Pas d’impôt à payer, et 666 € rendus par les impôts.' in t; inc.fill('45000')
    pg.get_by_label('Montant payé : Aide à domicile').fill(''); pg.get_by_label('Montant payé : Cotisation syndicale').fill(''); pg.wait_for_timeout(200)
    # avis d'impôt
    pg.get_by_role('button',name='Mettre le plafond de mon avis d’impôt').click(); pg.get_by_label('Plafond PER de l’avis d’impôt').fill('12500'); pg.wait_for_timeout(300)
    t=norm(pg.inner_text('main'))
    res['plafond avis : 12 500 €, encore 8 500']='plafond de ton avis d’impôt : 12 500 € · encore 8 500 €' in t
    pg.get_by_label('Plafond PER de l’avis d’impôt').fill(''); pg.get_by_role('button',name='Ajouter mes plafonds non utilisés').click()
    pg.get_by_label('Plafond PER non utilisé de 2024').fill('9000'); pg.wait_for_timeout(300); t=norm(pg.inner_text('main'))
    res['plafonds d’avant ajoutés, arrêt à la tranche du dessous']='plafond 2026 : 13 710 € (estimé)' in t and 'Plus 9 000 € non utilisés les années d’avant.' in t and '6 270 € par mois' in t and 'ne font plus gagner que 11 € environ, au lieu de 30 €' in t
    res['PER dit une seule fois']='déductibles en 2026' not in t and 'Celui de 2023 est perdu après le 31/12/2026.' in t
    res['plafonds d’avant gardés']=st(pg,y)['taxProfile'].get('perUnused')=={'2024':9000}
    pg.get_by_role('button',name='Mettre le plafond de mon avis d’impôt').click(); pg.get_by_label('Plafond PER de l’avis d’impôt').fill('12500'); pg.wait_for_timeout(300)
    # parts
    pg.get_by_role('radio',name='En couple').click(); pg.wait_for_timeout(200)
    pg.get_by_role('radio',name='Par mois',exact=True).click(); pg.get_by_label('Impôt pris sur ta fiche de paie',exact=True).fill('50'); pg.wait_for_timeout(200); t=norm(pg.inner_text('main'))
    res['année entière, pas depuis janvier']='Pris sur ton salaire en 2026 environ 600 €' in t and ('Restera à payer, en septembre 2027' in t or 'On devrait te rendre, à l’été 2027' in t) and 'taux juste' in t
    s=st(pg,y); tp=s.get('taxProfile',{})
    res['profil gardé']=tp.get('income')==45000 and tp.get('perPayment')==4000 and tp.get('parts')==2 and tp.get('perCapNotice')==12500
    pg.get_by_role('button',name='Budget').first.click(); pg.wait_for_timeout(200); pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(300)
    res['retour : valeurs gardées']=pg.get_by_label('Revenu net imposable de l’année').input_value()=='45000' and pg.get_by_role('radio',name='En couple').get_attribute('aria-checked')=='true'
    pg.get_by_role('button',name='Détails').click(); pg.wait_for_timeout(300)
    res['Détails → Réglages']='Taux et barèmes' in norm(pg.inner_text('main'))
    pg.get_by_role('button',name='Fiscalité').first.click(); pg.wait_for_timeout(300)
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/fiscalite_mobile.png',full_page=True)
    for k,v in res.items(): print('OK ' if v else 'KO ', k)
    print('erreurs:',errs)
    b.close()
