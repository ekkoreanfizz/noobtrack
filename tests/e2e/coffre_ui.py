"""Mot de passe : premier chiffrement, ouverture, oubli, deux fenêtres, Windows Hello simulé, sauvegarde.
Lance son propre serveur (données dans un dossier temporaire). Avant : npx vite build, puis
npx esbuild server/standalone.ts --bundle --platform=node --format=cjs --outfile=/tmp/coffre/serveur.cjs && cp -r dist /tmp/coffre/
Usage : python3 tests/e2e/coffre_ui.py [dossier du serveur]"""
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

SRV = sys.argv[1] if len(sys.argv) > 1 else '/tmp/coffre'
DIR = tempfile.mkdtemp(prefix='coffre-')
URL = 'http://localhost:5173/'
PASS, PASS2, PASS3 = 'cheval lampe orange', 'bateau cactus violet', 'tigre moulin neuf'
ko = 0
def ok(name, cond, more=''):
    global ko
    print('OK' if cond else 'KO', name, '' if cond else more); ko += not cond

def state(cash):
    y = {'savingsAccounts': [{'id': 'la', 'name': 'Livret A', 'rate': 1.7, 'ceiling': 22950, 'balance': cash, 'isPreset': True, 'presetKey': 'livretA'}]}
    return {'years': {'2026': y}, 'currentYear': 2026}
def write(name, data):
    os.makedirs(f'{DIR}/donnees/copies', exist_ok=True)
    with open(f'{DIR}/donnees/{name}', 'w') as f: json.dump(data, f)
def files():
    out = {}
    for base, _, names in os.walk(f'{DIR}/donnees'):
        for n in names:
            with open(os.path.join(base, n)) as f: out[n] = f.read()
    return out
readable = lambda t: 'savingsAccounts' in t or 'Livret A' in t
put = lambda body: urllib.request.urlopen(urllib.request.Request(URL + 'api/donnees', json.dumps(body).encode(), {'Content-Type': 'application/json'}, method='PUT')).status

def server():
    p = subprocess.Popen(['node', f'{SRV}/serveur.cjs', '--no-open'], cwd=DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: urllib.request.urlopen(URL + 'api/donnees', timeout=1); return p
        except Exception: time.sleep(0.1)
    raise SystemExit('serveur muet')

def unlock(pg, pw):
    pg.get_by_label('Mot de passe', exact=True).fill(pw); pg.keyboard.press('Enter')
inside = lambda pg, t=15000: pg.locator('aside').wait_for(timeout=t)
def new_password(pg, pw):
    pg.get_by_label('Mot de passe', exact=True).fill(pw); pg.get_by_label('Encore une fois').fill(pw)
def settings(pg, tab):
    pg.locator('aside').get_by_role('button', name='Réglages', exact=True).click(); pg.get_by_role('tab', name=tab).click()

write('noobtrack.json', {'fin-tracker-v2': state(12000)}); write('noobtrack-precedent.json', {'fin-tracker-v2': state(11000)})
write('copies/noobtrack-2026-12-20.json', {'fin-tracker-v2': state(10000)})
srv = server()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True); pg = ctx.new_page(); pg.set_default_timeout(9000)
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)[:200])); pg.on('console', lambda m: errors.append(m.text[:300]) if 'Content Security' in m.text else None)
        # ── Première fois : anciennes données lisibles
        pg.goto(URL); pg.evaluate("(v)=>{localStorage.setItem('fin-tracker-v2',v);localStorage.setItem('noobtrack-watchlist','[1]')}", json.dumps(state(12000), separators=(',', ':'))); pg.reload()
        pg.get_by_text('Choisis ton mot de passe').wait_for()
        new_password(pg, 'court'); ok('mot de passe trop court refusé', pg.get_by_role('button', name='Continuer').is_disabled())
        new_password(pg, PASS); pg.get_by_role('button', name='Continuer').click()
        key = re.sub(r'\s+', '-', pg.get_by_test_id('cle').inner_text().strip())
        ok('rien de chiffré avant la confirmation', readable(files()['noobtrack.json']))
        ok('clé à noter avant de continuer', pg.get_by_role('button', name='Protéger mes données').is_disabled())
        pg.get_by_label('Je l’ai notée ailleurs').check(); pg.get_by_role('button', name='Protéger mes données').click(); inside(pg)
        ok('les données sont là', pg.get_by_text(re.compile(r'12\s000')).count() > 0)
        pg.wait_for_timeout(1500); f = files()
        ok('dossier et copies chiffrés', len(f) >= 3 and not any(readable(t) for t in f.values()), str({k: readable(t) for k, t in f.items()}))
        ls = pg.evaluate('JSON.stringify(localStorage)'); ok('navigateur chiffré', not readable(ls) and 'noobtrack-watchlist' not in ls)
        # ── Verrouiller, mauvais puis bon mot de passe
        pg.get_by_role('button', name='Verrouiller l’appli').click(); pg.get_by_text('Tes données sont verrouillées').wait_for()
        unlock(pg, 'pas le bon du tout'); pg.get_by_text('Ce n’est pas le bon mot de passe.').wait_for(); ok('mauvais mot de passe refusé', pg.locator('aside').count() == 0)
        unlock(pg, PASS); inside(pg); ok('bon mot de passe', pg.get_by_text(re.compile(r'12\s000')).count() > 0)
        # ── Changer de mot de passe et modifier juste avant de fermer
        settings(pg, 'Données et sécurité'); pg.get_by_role('button', name='Changer', exact=True).click()
        dlg = pg.get_by_role('dialog'); dlg.get_by_label('Mot de passe actuel').fill('faux mot de passe'); new_password(dlg, PASS2); dlg.get_by_role('button', name='Changer', exact=True).click()
        dlg.get_by_text('Ce n’est pas ton mot de passe actuel.').wait_for(); dlg.get_by_label('Mot de passe actuel').fill(PASS); dlg.get_by_role('button', name='Changer', exact=True).click()
        pg.get_by_text('Ton mot de passe est changé.').wait_for()
        pg.get_by_label('Verrouiller toute seule').select_option('30'); pg.reload(); pg.get_by_label('Mot de passe', exact=True).wait_for()
        unlock(pg, PASS); pg.get_by_text('Ce n’est pas le bon mot de passe.').wait_for(); ok('l’ancien ne marche plus', True)
        unlock(pg, PASS2); inside(pg); settings(pg, 'Données et sécurité'); ok('réglage changé juste avant la fermeture gardé', pg.get_by_label('Verrouiller toute seule').input_value() == '30')
        time.sleep(1); heads = {json.dumps(json.loads(t)['head']['pass']) for t in files().values()}; ok('les copies suivent le nouveau mot de passe', len(heads) == 1, str(len(heads)))
        # ── Deux fenêtres du même navigateur
        two = ctx.new_page(); two.goto(URL); unlock(two, PASS2); inside(two); pg.get_by_text('Ouvert dans une autre fenêtre').wait_for(timeout=8000); ok('une seule fenêtre à la fois', True)
        # ── Oubli : clé de secours
        two.close(); pg.get_by_role('button', name='Mot de passe oublié ?').click(); pg.get_by_label('Clé de secours').fill(key.lower()); pg.get_by_role('button', name='Ouvrir', exact=True).click()
        pg.get_by_text('Choisis un nouveau mot de passe').wait_for(); new_password(pg, PASS3); pg.get_by_role('button', name='Enregistrer et ouvrir').click(); inside(pg); ok('clé de secours puis nouveau mot de passe', pg.get_by_text(re.compile(r'12\s000')).count() > 0)
        # ── Sauvegarde chiffrée, tout effacer, restaurer
        settings(pg, 'Données et sécurité')
        with pg.expect_download() as d: pg.get_by_role('button', name='Sauvegarder maintenant').first.click()
        saved = f'{DIR}/sauvegarde.json'; d.value.save_as(saved); ok('sauvegarde chiffrée', not readable(open(saved).read()) and 'coffre' in open(saved).read())
        pg.get_by_role('button', name='Tout effacer…').click(); pg.get_by_label('Confirmation').fill('EFFACER'); pg.get_by_role('button', name='Tout effacer', exact=True).click()
        pg.get_by_label('Mot de passe', exact=True).wait_for(); unlock(pg, PASS3); pg.get_by_text('Tout ton patrimoine').wait_for(); ok('tout effacer garde le mot de passe', True)
        pg.get_by_label('Fichier de sauvegarde').set_input_files(saved); pg.get_by_label('Mot de passe', exact=True).wait_for(); unlock(pg, PASS3); inside(pg); ok('sauvegarde restaurée', pg.get_by_text(re.compile(r'12\s000')).count() > 0)
        # ── Windows Hello simulé, puis un appareil qui ne donne pas de secret
        cdp = ctx.new_cdp_session(pg); cdp.send('WebAuthn.enable')
        opts = {'protocol': 'ctap2', 'ctap2Version': 'ctap2_1', 'transport': 'internal', 'hasResidentKey': True, 'hasUserVerification': True, 'isUserVerified': True, 'automaticPresenceSimulation': True}
        weak = cdp.send('WebAuthn.addVirtualAuthenticator', {'options': opts})['authenticatorId']
        settings(pg, 'Général'); settings(pg, 'Données et sécurité'); sw = pg.get_by_role('switch', name='Windows Hello'); sw.click(); pg.get_by_text('ne permet pas encore').wait_for(); ok('sans secret : le mot de passe reste', sw.get_attribute('aria-checked') == 'false')
        cdp.send('WebAuthn.removeVirtualAuthenticator', {'authenticatorId': weak}); cdp.send('WebAuthn.addVirtualAuthenticator', {'options': {**opts, 'hasPrf': True}})
        sw.click(); pg.get_by_text('Windows Hello est activé.').wait_for(); pg.get_by_role('button', name='Verrouiller maintenant').click()
        hello, field = pg.get_by_role('button', name='Ouvrir avec Windows Hello'), pg.get_by_label('Mot de passe', exact=True)
        hello.wait_for(); ok('Windows Hello d’abord, sans champ de mot de passe', field.count() == 0)
        pg.get_by_role('button', name='Utiliser le mot de passe').click(); field.wait_for(); hello.wait_for(state='detached'); ok('le champ prend la place du bouton, prêt à écrire', field.evaluate('e => e === document.activeElement'))
        unlock(pg, 'pas le bon du tout'); pg.get_by_text('Ce n’est pas le bon mot de passe.').wait_for(); unlock(pg, PASS3); inside(pg); ok('mot de passe toujours possible avec Windows Hello', True)
        pg.get_by_role('button', name='Verrouiller l’appli').click(); pg.get_by_role('button', name='Utiliser le mot de passe').click(); pg.get_by_role('button', name='Revenir à Windows Hello').click(); field.wait_for(state='detached'); ok('retour à Windows Hello', hello.is_visible())
        hello.click(); inside(pg); ok('ouverture avec Windows Hello', pg.get_by_text(re.compile(r'12\s000')).count() > 0)
        # ── Autre navigateur : dossier chiffré, vieilles données lisibles de son côté
        c2 = b.new_context(viewport={'width': 1440, 'height': 900}); q = c2.new_page(); q.goto(URL); q.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(state(777), separators=(',', ':'))); q.reload()
        unlock(q, PASS3); q.get_by_text('Quelles données veux-tu garder ?').wait_for(); q.get_by_role('button', name='Garder celles-ci').first.click(); inside(q)
        ok('autre navigateur : le dossier choisi', q.get_by_text(re.compile(r'12\s000')).count() > 0); ok('autre navigateur : plus rien de lisible', not readable(q.evaluate('JSON.stringify(localStorage)')))
        q.wait_for_timeout(1000); f = files(); ok('les données écartées sont gardées, chiffrées', any('non-gardees' in n for n in f) and not any(readable(t) for t in f.values()))
        # ── Verrou après 15 minutes (horloge avancée)
        c3 = b.new_context(); r = c3.new_page(); r.clock.install(); r.goto(URL); unlock(r, PASS3); r.clock.run_for(1000); inside(r); r.clock.fast_forward('31:00'); r.clock.run_for(15000); r.get_by_text('sans activité').wait_for(timeout=8000); ok('verrouillée après un moment', True)
        # ── Plus de clé non plus
        r.get_by_role('button', name='Mot de passe oublié ?').click(); r.get_by_role('button', name='Je n’ai plus la clé').click(); r.get_by_label('Pour confirmer').fill('EFFACER'); r.get_by_role('button', name='Repartir de zéro').click(); r.get_by_text('Choisis ton mot de passe').wait_for(); ok('repartir de zéro', True)
        # ── Fichier de données abîmé : prévenu, copies proposées, enregistrement repris
        F = f'{DIR}/donnees/noobtrack.json'; good = lambda: isinstance(json.loads(open(F).read()), dict)
        def fresh(cash):
            c = b.new_context(viewport={'width': 1440, 'height': 900}); w = c.new_page(); w.set_default_timeout(9000); w.on('pageerror', lambda e: errors.append(str(e)[:200])); shutil.rmtree(f'{DIR}/donnees'); write('noobtrack.json', {'fin-tracker-v2': state(cash)}); w.goto(URL)
            new_password(w, PASS); w.get_by_role('button', name='Continuer').click(); w.get_by_label('Je l’ai notée ailleurs').check(); w.get_by_role('button', name='Protéger mes données').click(); inside(w); w.wait_for_timeout(4000); return c, w
        def damage(text):
            with open(F, 'w') as x: x.write(text)
        broken = lambda pg: pg.get_by_text('Ton fichier de données est abîmé').wait_for()
        c4, w = fresh(4321); half = open(F).read()[:300]
        w.goto('about:blank'); damage(half); w.goto(URL); broken(w); ok('fichier coupé : l’appli prévient', True); ok('rien changé avant le choix', open(F).read() == half)
        shot = os.environ.get('SHOT'); shot and w.screenshot(path=shot)
        w.get_by_role('button', name='Reprendre cette copie').click(); unlock(w, PASS); inside(w); ok('copie du navigateur reprise', w.get_by_text(re.compile(r'4\s321')).count() > 0); ok('fichier réparé', good())
        aside = [n for n in os.listdir(f'{DIR}/donnees/copies') if n.endswith('.abime')]; ok('fichier abîmé mis de côté', len(aside) == 1 and open(f'{DIR}/donnees/copies/{aside[0]}').read() == half)
        time.sleep(1); was = open(F).read(); settings(w, 'Données et sécurité'); w.get_by_label('Verrouiller toute seule').select_option('30'); w.wait_for_timeout(4500); ok('l’enregistrement dans le dossier a repris', good() and open(F).read() != was)
        # Autre navigateur, sans copie à lui : celles du dossier
        w.goto('about:blank'); damage('\0' * 500); c5 = b.new_context(); v = c5.new_page(); v.set_default_timeout(9000); v.goto(URL); broken(v); ok('navigateur vide : pas d’écran de bienvenue', v.get_by_text('Tout ton patrimoine').count() == 0)
        v.get_by_role('button', name='Reprendre cette copie').click(); unlock(v, PASS); inside(v); ok('copie du dossier reprise', v.get_by_text(re.compile(r'4\s321')).count() > 0 and good())
        # Contenu chiffré modifié : visible seulement une fois le mot de passe tapé
        v.wait_for_timeout(1000); v.goto('about:blank'); t = json.loads(open(F).read()); t['body'] = 'AAAA' + t['body'][4:]; damage(json.dumps(t)); v.goto(URL); unlock(v, PASS); broken(v); ok('contenu chiffré abîmé : l’appli prévient aussi', True)
        v.get_by_role('button', name='Reprendre cette copie').click(); unlock(v, PASS); inside(v); ok('reprise après un contenu abîmé', v.get_by_text(re.compile(r'4\s321')).count() > 0)
        # Dossier qui ne répond plus : dit à l'écran, puis le message part
        v.route('**/api/donnees', lambda r: r.abort()); settings(v, 'Données et sécurité'); v.get_by_label('Verrouiller toute seule').select_option('60'); v.get_by_text('n’arrive plus à écrire').wait_for(timeout=20000); ok('dossier injoignable : l’appli prévient', True)
        v.unroute('**/api/donnees'); v.get_by_text('n’arrive plus à écrire').wait_for(state='detached', timeout=9000); ok('le message part quand ça remarche', True)
        # Plus aucune copie lisible
        v.goto('about:blank'); shutil.rmtree(f'{DIR}/donnees'); os.makedirs(f'{DIR}/donnees'); damage(''); c6 = b.new_context(); z = c6.new_page(); z.goto(URL); z.get_by_text('Aucune copie lisible').wait_for(); z.get_by_role('button', name='Repartir de zéro').click(); z.get_by_text('Choisis ton mot de passe').wait_for(); ok('sans copie : repartir de zéro', True)
        ok('aucune erreur dans la page', not errors, str(errors[:3])); b.close()
finally:
    srv.terminate(); shutil.rmtree(DIR, ignore_errors=True)
print('tout passe' if not ko else f'{ko} KO'); sys.exit(1 if ko else 0)
