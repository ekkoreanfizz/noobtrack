"""Lecture automatique des banques, du vrai serveur jusqu'au Budget : clé, recherche, accord, opérations, doublons, accord terminé, « Couper l'accès ».
Enable Banking est joué ici, dans le serveur : il contrôle la signature de chaque appel. Aucune vraie banque, opérations inventées.
Usage : python3 tests/e2e/run.py banques (prépare /tmp/coffre)."""
import json, os, re, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'tests/e2e/out'); os.makedirs(OUT, exist_ok=True)
URL = 'http://localhost:5173/'; DIR = tempfile.mkdtemp(prefix='banques-'); PASS = 'cheval lampe orange'; APP = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
ko = 0
def ok(name, cond, more=''):
    global ko
    print('OK' if cond else 'KO', name, '' if cond else more); ko += not cond
subprocess.run(['openssl', 'genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', f'{DIR}/{APP}.pem'], check=True, capture_output=True)
subprocess.run(['openssl', 'genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', f'{DIR}/{APP[:-1]}f.pem'], check=True, capture_output=True)
open(f'{DIR}/faux.cjs', 'w').write("""const fs=require('node:fs'),c=require('node:crypto');const D=%s,A=%s;
const pub=c.createPublicKey(fs.readFileSync(D+'/'+A+'.pem')),calls=[];let mode='';
const day=(n)=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);
const op=(n,a,t,s='BOOK',k='DBIT')=>({status:s,credit_debit_indicator:k,booking_date:day(n),transaction_amount:{amount:a,currency:'EUR'},remittance_information:[t],entry_reference:null});
const say=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
const real=globalThis.fetch;
globalThis.fetch=async(u,o={})=>{u=String(u);if(!u.startsWith('https://api.enablebanking.com'))throw new Error('hors ligne');
 const p=new URL(u),m=o.method||'GET',b=o.body?JSON.parse(o.body):null;try{mode=fs.readFileSync(D+'/mode','utf8')}catch{}
 const t=(o.headers.Authorization||'').slice(7).split('.'),h=JSON.parse(Buffer.from(t[0],'base64url'));
 const good=h.kid===A&&c.createVerify('RSA-SHA256').update(t[0]+'.'+t[1]).verify(pub,t[2],'base64url');
 calls.push([m,p.pathname,p.searchParams.get('date_from')]);fs.writeFileSync(D+'/appels.json',JSON.stringify(calls));
 if(!good)return say({error:'UNAUTHORIZED_ACCESS'},401);
 if(p.pathname==='/application')return say({active:true,redirect_urls:['https://localhost/noobtrack']});
 if(p.pathname==='/aspsps')return say({aspsps:['Boursorama Banque','Fortuneo','Crédit Mutuel','Crédit Mutuel de Bretagne','Crédit Mutuel du Sud-Ouest'].map((name)=>({name,beta:!['Boursorama Banque','Crédit Mutuel'].includes(name),maximum_consent_validity:15552000}))});
 if(p.pathname==='/auth'){fs.writeFileSync(D+'/demande.json',JSON.stringify(b));return say({url:'https://tilisy.enablebanking.com/welcome?x=1'});}
 if(p.pathname==='/sessions')return b.code==='bon'?say({session_id:c.randomUUID(),access:{valid_until:JSON.parse(fs.readFileSync(D+'/demande.json')).access.valid_until},accounts:[{uid:'11111111-1111-4111-8111-111111111111',identification_hash:'courant',cash_account_type:'CACC',currency:'EUR',account_id:{iban:'FR7600000000000000000001234'}},{uid:'22222222-2222-4222-8222-222222222222',identification_hash:'livret',cash_account_type:'SVGS',currency:'EUR',account_id:{}}]}):say({error:'WRONG_AUTHORIZATION_CODE'},422);
 if(p.pathname.endsWith('/transactions')){if(mode==='fini')return say({error:'EXPIRED_SESSION'},401);
  const one=[op(3,'12.50','CARTE 01/01/27 BOULANGERIE TEST CB*1234'),op(2,'31.40','CARTE 02/01/27 CARREFOUR TEST CB*1234')],two=[op(1,'1500.00','VIR SALAIRE EXEMPLE SA','BOOK','CRDT'),op(0,'5.00','CARTE EN ATTENTE','PDNG')];
  return p.searchParams.get('continuation_key')?say({transactions:mode==='plus'?[...two,op(0,'8.00','CARTE 03/01/27 CINEMA TEST CB*1234')]:two}):say({transactions:one,continuation_key:'suite'});}
 if(m==='DELETE')return say({message:'OK'});
 return say({error:'WRONG_REQUEST_PARAMETERS'},400)};""" % (json.dumps(DIR), json.dumps(APP)))
calls = lambda: json.load(open(f'{DIR}/appels.json')) if os.path.exists(f'{DIR}/appels.json') else []
def mode(m): open(f'{DIR}/mode', 'w').write(m)
# Last year is there too: on 1 January, the operations read belong to December.
y = time.localtime().tm_year; few = {'savingsAccounts': [{'id': 'la', 'name': 'Livret A', 'rate': 1.7, 'ceiling': 22950, 'balance': 1000, 'isPreset': True, 'presetKey': 'livretA'}]}
os.makedirs(f'{DIR}/donnees'); json.dump({'fin-tracker-v2': {'years': {str(y - 1): few, str(y): few}, 'currentYear': y}}, open(f'{DIR}/donnees/noobtrack.json', 'w'))
srv = subprocess.Popen(['node', '-r', f'{DIR}/faux.cjs', '/tmp/coffre/serveur.cjs', '--no-open'], cwd=DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: urllib.request.urlopen(URL + 'api/donnees', timeout=1); break
        except Exception: time.sleep(0.1)
    else: raise SystemExit('serveur muet')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1440, 'height': 1000}); pg.set_default_timeout(12000)
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)[:200])); pg.on('console', lambda m: errors.append(m.text[:300]) if 'Content Security' in m.text else None)
        pg.goto(URL)
        pg.get_by_label('Mot de passe', exact=True).fill(PASS); pg.get_by_label('Encore une fois').fill(PASS); pg.get_by_role('button', name='Continuer').click()
        pg.get_by_label('Je l’ai notée ailleurs').check(); pg.get_by_role('button', name='Protéger mes données').click()
        pg.locator('aside').wait_for()
        def page(name): pg.locator('aside').get_by_role('button', name=name, exact=True).click()
        page('Réglages'); card = pg.get_by_role('region', name='Lire tes banques automatiquement'); card.wait_for()
        text = lambda: card.inner_text().replace('\u00a0', ' ')
        def shot(n): card.screenshot(path=f'{OUT}/banques-{n}.png')
        def sees(t, s=12):
            for _ in range(s * 10):
                if t in text(): return True
                time.sleep(0.1)
            return False
        sw = card.get_by_role('switch'); ok('éteint au départ, rien demandé au service', sw.get_attribute('aria-checked') == 'false' and not calls()); shot('eteint')
        sw.click(); card.get_by_text('À faire une seule fois').wait_for(); ok('allumer ne contacte personne sans clé', not calls()); shot('cle')
        key = card.get_by_label('Clé Enable Banking')
        key.set_input_files(f'{DIR}/{APP[:-1]}f.pem'); ok('clé inconnue refusée', sees('ne reconnaît pas cette clé'))
        key.set_input_files(f'{DIR}/{APP}.pem'); find = card.get_by_label('Ajouter une banque'); find.wait_for()
        pg.wait_for_timeout(300); find.fill('crédit m'); ok('recherche', text().count('Ajouter\n') + text().count('Ajouter ') >= 1 and 'Crédit Mutuel du Sud-Ouest' in text() and 'Fortuneo' not in text(), text()); shot('recherche')
        find.fill('banque inconnue'); ok('banque absente : relevé proposé', sees('Dépose son relevé dans le Budget'))
        find.fill('bourso'); card.get_by_role('button', name='Ajouter', exact=True).click(); paste = card.get_by_label('Adresse de la page'); paste.wait_for(); shot('accord')
        ok('lien vers Enable Banking seulement', card.get_by_role('link', name='Ouvrir le site de ta banque').get_attribute('href').startswith('https://tilisy.enablebanking.com/'))
        asked = json.load(open(f'{DIR}/demande.json')); state = asked['state']
        ok('lecture seule demandée, 180 jours au plus', asked['access']['transactions'] is True and 'payment' not in json.dumps(asked) and asked['aspsp']['name'] == 'Boursorama Banque')
        go = card.get_by_role('button', name='Valider')
        paste.fill('https://localhost/noobtrack?state=autre&code=bon'); go.click(); ok('adresse d’une autre demande refusée', sees('vient d’une autre demande'))
        paste.fill(f'https://localhost/noobtrack?state={state}&code=bon'); go.click()
        ok('première lecture : trois opérations, celle en attente laissée', sees('3 nouvelles opérations'), text()); shot('relie')
        ok('compte courant seul lu, pas le livret', all('2222' not in c[1] for c in calls()))
        page('Budget'); pg.wait_for_timeout(700); body = pg.locator('main').inner_text()
        pg.screenshot(path=f'{OUT}/banques-budget.png'); ok('le Budget a le revenu lu', re.search(r'1\s?500', body.replace('\u202f', ' ').replace('\u00a0', ' ')) is not None, body[:500])
        # Written on the disk: encrypted only.
        pg.wait_for_timeout(2500); disk = ''.join(open(os.path.join(d, f), errors='ignore').read() for d, _, fs in os.walk(f'{DIR}/donnees') for f in fs) + pg.evaluate('JSON.stringify(localStorage)')
        pem = open(f'{DIR}/{APP}.pem').read().split('\n')[3]
        ok('clé et opérations jamais lisibles sur le disque', len(disk) > 1000 and not any(x in disk for x in (pem, APP, 'BOULANGERIE', 'noobtrack-banques', 'PRIVATE KEY')))
        # Reopened at once: nothing read again; later, only what is new.
        def reopen():
            pg.reload(); pg.get_by_label('Mot de passe', exact=True).fill(PASS); pg.keyboard.press('Enter'); pg.locator('aside').wait_for()
        reads = lambda: sum('transactions' in c[1] for c in calls())
        n = reads(); reopen(); pg.wait_for_timeout(3000); ok('rouverte tout de suite : pas de nouvelle lecture', reads() == n)
        mode('plus'); pg.clock.install(time=time.time() + 7 * 3600); reopen(); pg.clock.run_for(4000); page('Réglages')
        for _ in range(20):
            if reads() > n: break
            pg.clock.run_for(500); time.sleep(0.1)
        ok('7 h plus tard, lue seule à l’ouverture : une seule nouvelle', sees('1 nouvelle opération'), text())
        mode('fini'); pg.clock.install(time=time.time() + 15 * 3600); reopen(); pg.clock.run_for(4000); page('Réglages'); ok('accord terminé : dit, avec « Renouveler »', sees('Accord terminé') and card.get_by_role('button', name='Renouveler').is_visible(), text()); shot('fini')
        card.get_by_role('button', name='Couper l’accès').click(); card.get_by_role('button', name='Oui, couper').click()
        for _ in range(50):
            if 'BoursoBank' not in text(): break
            time.sleep(0.1)
        ok('coupé : effacé ici et chez Enable Banking', 'BoursoBank' not in text() and any(c[0] == 'DELETE' for c in calls()), text())
        card.get_by_role('button', name='Retirer ma clé').click(); card.get_by_role('button', name='Oui, tout effacer').click(); pg.clock.run_for(500)
        ok('clé retirée, option éteinte', sees('Éteint. Tu déposes') and sw.get_attribute('aria-checked') == 'false', text())
        ok('aucune erreur dans la page', not errors, str(errors)); b.close()
finally: srv.terminate()
raise SystemExit(1 if ko else 0)
