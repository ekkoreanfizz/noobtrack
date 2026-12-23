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
    ctx=br.new_context(viewport={'width':1440,'height':1000},permissions=['clipboard-read','clipboard-write']); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: js(r,{}))
    pg.route('**/api/historique',hist); pg.route('**/api/flux',flux); pg.route('**/api/search',lambda r: js(r,{'results':[]}))
    pg.route('**/api/stock-quotes',lambda r: js(r,{'quotes':[{'ticker':t,'price':100,'changePercent':0.4,'currency':'EUR','resolvedSymbol':t} for t in json.loads(r.request.post_data or '{}').get('tickers',[])]}))
    pg.context.route('**://www.youtube-nocookie.com/**',lambda r: r.fulfill(status=200,content_type='text/html',body='lecteur'))
    try:
        seed(pg)
        pg.get_by_role('button',name='Ressources').first.click(); pg.wait_for_timeout(3000)
        ve=pg.get_by_role('region',name='La vidéo du vendredi'); m=pg.get_by_role('region',name='Le point du mardi'); le=pg.get_by_role('region',name='Mes lectures')
        ti=pg.get_by_role('region',name='Les titres dont on parle'); D=lambda: pg.get_by_role('dialog'); src=lambda: D().locator('iframe').get_attribute('src') or ''
        def close(): pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        t=norm(ti.inner_text()); first=norm(ti.locator('button[title*="voir ce qui en est dit"]').first.inner_text())
        res['une seule liste, thèmes à part']='bioMérieux' in t and 'Orange' in t and 'Bilan' not in t
        res['ton titre en premier, vidéo et article']='Saint-Gobain' in first and 'Dans tes titres' in first and 'Ven. 13:40' in first and 'Article' in first
        res['titre inconnu sans graphique']='Cours non trouvé' in t
        res['pas de variation']='%' not in t
        res['filtre : à toi ou suivis']=ti.get_by_role('button',name='À toi ou suivis 1').count()==1
        ve.get_by_role('button',name='Voir ses 5 titres').click(); pg.wait_for_timeout(800)
        res['lecteur au bon moment']='bbbbbbbbbbb?start=292' in src()
        res['notre graphique à côté']='une bougie = 1 mois' in norm(D().inner_text())
        D().get_by_role('button',name='+ Suivre ce titre').click(); pg.wait_for_timeout(300)
        res['suivi dans la watchlist']='BIM.PA' in (pg.evaluate("localStorage.getItem('noobtrack-watchlist')") or '')
        D().get_by_role('button',name='Suivant').click(); pg.wait_for_timeout(500)
        res['suivant : Orange à 09:02']='start=542' in src()
        D().get_by_role('button',name='Fiche complète').click(); pg.wait_for_timeout(1200)
        res['fiche complète']=D().get_by_role('tab',name='Entreprise').count()==1
        close(); close()
        res['fermé, reprise']='Reprendre à Saint-Gobain' in norm(ve.inner_text())
        res['filtre : pas encore vus']=ti.get_by_role('button',name='Pas encore vus 3').count()==1
        ti.locator('button[title^="Saint-Gobain"]').click(); pg.wait_for_timeout(500)
        a=src(); D().get_by_role('button',name='Point Hebdo libre').click(); pg.wait_for_timeout(300)
        res['une fenêtre : vidéo puis article']='start=820' in a and 'Je garde ma ligne' in norm(D().inner_text())
        close()
        m.get_by_role('button',name='Regarder').click(); pg.wait_for_timeout(700); D().get_by_role('button',name='Actions françaises').click(); pg.wait_for_timeout(500)
        res['mardi : partie lue à côté d’un graphique']='ccccccccccc?start=1850' in src() and 'une bougie = 1 mois' in norm(D().inner_text())
        close()
        clip=lambda x: pg.evaluate('x=>navigator.clipboard.writeText(x)',x)
        clip('bonjour'); m.get_by_role('button',name='Trouver ses titres').click(); pg.wait_for_timeout(300)
        res['mardi : rien copié, expliqué']='affiche la transcription' in norm(m.inner_text())
        clip('0:00\nbonsoir à tous et bienvenue dans ce point de marché\n6:10\non commence par safran et ses résultats\n12:05\npuis saint-gobain'); m.get_by_role('button',name='Trouver ses titres').click(); pg.wait_for_timeout(900)
        t=norm(ti.inner_text())
        res['mardi : titres en un clic']='Safran' in t and 'Mar. 6:10' in t and 'Mar. 12:05' in t and '2 titres trouvés' in norm(m.inner_text())
        ti.locator('button[title^="Safran"]').click(); pg.wait_for_timeout(600)
        res['mardi : titre à sa minute']='ccccccccccc?start=370' in src()
        close()
        le.get_by_role('button',name='Voir l’essentiel').click(); pg.wait_for_timeout(500); at=norm(D().inner_text())
        res['article : thèmes, convictions, ton titre']='Intelligence artificielle' in at and 'allégé ma position' in at and 'Tes titres dans cet article' in at
        D().get_by_role('region',name='Article').get_by_role('button',name='Safran').click(); pg.wait_for_timeout(900); d=norm(D().inner_text())
        res['article : phrase et graphique']='allégé ma position' in d and 'une bougie = 1 mois' in d
        close()
        res['retour à l’article']='Ses thèmes' in norm(D().inner_text())
        D().get_by_role('button',name='Point Hebdo payant').click(); pg.wait_for_timeout(300)
        clip('LVMH\nJe n’aime pas cette valeur en ce moment, je préfère attendre un peu avant de regarder.\nAirbus\nRien de neuf.'); D().get_by_role('button',name='Coller l’article').click(); pg.wait_for_timeout(500); at=norm(D().inner_text())
        res['article payant : collé puis lu']='Je n’aime pas cette valeur' in at and 'Airbus' in at
        res['texte collé non gardé en entier']='Rien de neuf' not in (pg.evaluate("localStorage.getItem('noobtrack-articles-lus')") or '')
        close()
        pg.evaluate("localStorage.removeItem('noobtrack-transcriptions')"); pg.evaluate("Object.defineProperty(navigator,'clipboard',{value:{readText:()=>Promise.reject()}})")
        m.get_by_role('button',name='effacer').click(); m.get_by_role('button',name='Trouver ses titres').click(); m.get_by_label('Trouver ses titres').last.fill('0:00\nbonsoir à tous et bienvenue dans ce point de marché\n6:10\non commence par safran et ses résultats'); pg.wait_for_timeout(500)
        res['presse-papiers refusé : collé à la main']='1 titres trouvés' in norm(m.inner_text()) or '1 titre trouvé' in norm(m.inner_text())
        pg.get_by_role('button',name='Marché de la semaine').first.click(); pg.wait_for_timeout(1500)
        w=pg.get_by_role('region',name='Les titres de la vidéo du vendredi')
        res['semaine : titres sans variation']='LVMH' in w.inner_text() and '%' not in w.inner_text()
        w.get_by_role('button',name='LVMH').click(); pg.wait_for_timeout(500)
        res['semaine : ouvre la vidéo']='start=1103' in (src())
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
