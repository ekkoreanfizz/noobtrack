# 1.9.3 : page « Ressources » (vidéo du vendredi, titres analysés, point du mardi, lectures). Données fictives.
import json,sys,os,datetime,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; today=datetime.date.today()
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
def js(r,b): r.fulfill(status=200,content_type='application/json',body=json.dumps(b))
def hist(r):
    out={}
    for t in json.loads(r.request.post_data or '{}').get('tickers',[]):
        pts=[]
        for k in range(500,-1,-1):
            d=today-datetime.timedelta(days=k)
            if d.weekday()<5: c=round(100+10*math.sin(k/40),2); pts.append({'date':d.isoformat(),'close':c,'high':c,'low':c,'volume':1000})
        out[t]={'currency':'EUR','points':pts}
    js(r,{'results':out})
D='00:00 TEASER\n01:03 INTRODUCTION\n02:55 PORTEFEUILLE\n04:52 BIOMÉRIEUX\n09:02 ORANGE\n13:40 SAINT-GOBAIN\n18:23 LVMH/ZZTITRE\n1:43:51 BILAN\n1:48:40 CONCLUSION'
YT=[{'title':'BOURSE : exemple','link':'https://www.youtube.com/watch?v=bbbbbbbbbbb','date':(today-datetime.timedelta(days=5)).isoformat()+'T10:00:00Z','text':D,'image':None,'videoId':'bbbbbbbbbbb'}]
CH=[{'title':'Point de marché avec Nicolas Chéron | exemple','link':'https://www.youtube.com/watch?v=ccccccccccc','date':today.isoformat()+'T10:00:00Z','text':'00:00 Introduction\n6:05 Le Top / Flop\n30:50 Actions françaises et étrangères','image':None,'videoId':'ccccccccccc'}]
ART='\n'.join(['Une semaine calme, l’IA occupe encore le marché.']*30+['Safran','Personnellement, j’ai allégé ma position d’un tiers.','Saint-Gobain','Je garde ma ligne, je crois au dossier depuis longtemps.','#Conclusion'])
SUB=[{'title':'Point Hebdo libre','link':'https://exemple.substack.com/p/libre','date':today.isoformat()+'T08:00:00Z','text':ART,'image':None},{'title':'Point Hebdo payant','link':'https://exemple.substack.com/p/payant','date':(today-datetime.timedelta(days=3)).isoformat()+'T08:00:00Z','text':'Le début seulement.\nRead more','image':None}]
def flux(r):
    u=r.request.post_data or ''; js(r,{'items':YT if 'UULFThl4' in u else CH if 'UULVq0zi' in u else SUB})
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: js(r,{}))
    pg.route('**/api/historique',hist); pg.route('**/api/flux',flux); pg.route('**/api/search',lambda r: js(r,{'results':[]}))
    pg.route('**/api/stock-quotes',lambda r: js(r,{'quotes':[{'ticker':t,'price':100,'changePercent':0.4,'currency':'EUR','resolvedSymbol':t} for t in json.loads(r.request.post_data or '{}').get('tickers',[])]}))
    pg.context.route('**://www.youtube-nocookie.com/**',lambda r: r.fulfill(status=200,content_type='text/html',body='lecteur'))
    try:
        seed(pg)
        pg.get_by_role('button',name='Ressources').first.click(); pg.wait_for_timeout(1500)
        top=pg.get_by_role('region',name='Tes titres dont on parle'); band=pg.get_by_role('region',name='La vidéo du vendredi'); ti=pg.get_by_role('region',name='Les titres analysés')
        res['bandeau : 0 vu sur 5']='0 titre vu sur 5' in norm(band.inner_text())
        t=norm(ti.inner_text())
        res['titres du sommaire, thèmes à part']='bioMérieux' in t and 'Orange' in t and 'Le reste de la vidéo' in t and 'Bilan' in t
        res['titre inconnu sans graphique']='Cours non trouvé' in t
        res['pas de variation']='%' not in t
        res['bandeau : ton titre, vidéo et article']='1 de tes titres' in norm(top.inner_text()) and 'Vendredi 13:40' in norm(top.inner_text()) and 'Point Hebdo libre' in norm(top.inner_text())
        first=norm(ti.locator('button[title*="ouvrir la vidéo"]').first.inner_text())
        res['ton titre en premier, marqué']='Saint-Gobain' in first and 'Dans tes titres' in first
        res['filtre : à toi ou suivis']=ti.get_by_role('button',name='À toi ou suivis 1').count()==1
        band.get_by_role('button',name='Passer les titres en revue').click(); pg.wait_for_timeout(800)
        dlg=pg.get_by_role('dialog')
        res['lecteur au bon moment']='bbbbbbbbbbb?start=292' in (dlg.locator('iframe').get_attribute('src') or '')
        res['notre graphique à côté']='Cours sur 1 an' in norm(dlg.inner_text())
        dlg.get_by_role('button',name='+ Suivre ce titre').click(); pg.wait_for_timeout(300)
        res['suivi dans la watchlist']='BIM.PA' in (pg.evaluate("localStorage.getItem('noobtrack-watchlist')") or '')
        dlg.get_by_role('button',name='Suivant').click(); pg.wait_for_timeout(500)
        res['suivant : Orange à 09:02']='start=542' in (pg.get_by_role('dialog').locator('iframe').get_attribute('src') or '')
        pg.get_by_role('dialog').get_by_role('button',name='Fiche complète').click(); pg.wait_for_timeout(1200)
        res['fiche complète']=pg.get_by_role('dialog').get_by_role('tab',name='Entreprise').count()==1
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        res['fermé, 2 vus, reprise']='2 titres vus sur 5' in norm(band.inner_text()) and 'Reprendre à Saint-Gobain' in norm(band.inner_text())
        ti.get_by_role('button',name='Pas encore vus 3').click(); pg.wait_for_timeout(200)
        res['filtre : pas encore vus']='Orange' not in norm(ti.inner_text())
        pg.get_by_role('tab',name='Le point du mardi').click(); m=pg.get_by_role('region',name='Le point du mardi')
        m.get_by_role('button',name='Actions françaises').click(); pg.wait_for_timeout(700); d=pg.get_by_role('dialog')
        res['mardi : partie lue à côté d’un graphique']='ccccccccccc?start=1850' in (d.locator('iframe').get_attribute('src') or '') and 'Cours sur 1 an' in norm(d.inner_text())
        d.get_by_role('button',name='Le Top').click(); pg.wait_for_timeout(300)
        res['mardi : autre partie']='start=365' in (pg.get_by_role('dialog').locator('iframe').get_attribute('src') or '')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        m.get_by_label('Transcription de la vidéo').fill('rien de spécial dans ce texte '*5); m.get_by_role('button',name='Trouver les titres').click()
        res['mardi : texte sans titre expliqué']='Aucun titre reconnu' in norm(m.inner_text())
        m.get_by_label('Transcription de la vidéo').fill('0:00\nbonsoir à tous et bienvenue dans ce point de marché\n6:10\non commence par safran et ses résultats\n12:05\npuis saint-gobain'); m.get_by_role('button',name='Trouver les titres').click(); pg.wait_for_timeout(900)
        l=pg.get_by_role('region',name='Les titres dont il parle'); lt=norm(l.inner_text())
        res['mardi : titres de la transcription']='Safran' in lt and '6:10' in lt and 'Dans tes titres' in lt
        l.locator('button[title*="Safran"]').click(); pg.wait_for_timeout(600); d=pg.get_by_role('dialog')
        res['mardi : titre à sa minute']='ccccccccccc?start=370' in (d.locator('iframe').get_attribute('src') or '') and 'dans le point du mardi' in norm(d.inner_text())
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        res['bandeau : mardi aussi']='Mardi 12:05' in norm(top.inner_text())
        pg.get_by_role('tab',name='Mes lectures').click(); pg.wait_for_timeout(400); ar=pg.get_by_role('region',name='Article'); at=norm(ar.inner_text())
        res['article : thèmes, convictions, ton titre']='Intelligence artificielle' in at and 'allégé ma position' in at and 'Tes titres dans cet article' in at and 'Je garde ma ligne' in at
        ar.get_by_role('button',name='Safran').click(); pg.wait_for_timeout(700); d=norm(pg.get_by_role('dialog').inner_text())
        res['article : phrase et graphique']='allégé ma position' in d and 'Cours sur 1 an' in d
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        pg.get_by_role('region',name='Mes lectures').get_by_role('button',name='Point Hebdo payant').click(); pg.wait_for_timeout(300)
        ar.get_by_label('Texte de l’article').fill('LVMH\nJe n’aime pas cette valeur en ce moment, je préfère attendre un peu avant de regarder.\nAirbus\nRien de neuf.'); ar.get_by_role('button',name='Trouver les titres').click(); pg.wait_for_timeout(500)
        res['article payant : collé puis lu']='Je n’aime pas cette valeur' in norm(ar.inner_text()) and 'Airbus' in norm(ar.inner_text())
        res['texte collé non gardé en entier']='Rien de neuf' not in (pg.evaluate("localStorage.getItem('noobtrack-articles-lus')") or '')
        pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(1500)
        w=pg.get_by_role('region',name='Les titres de la vidéo du vendredi')
        res['semaine : titres sans variation']='LVMH' in w.inner_text() and '%' not in w.inner_text()
        w.get_by_role('button',name='LVMH').click(); pg.wait_for_timeout(500)
        res['semaine : ouvre la vidéo']='start=1103' in (pg.get_by_role('dialog').locator('iframe').get_attribute('src') or '')
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
