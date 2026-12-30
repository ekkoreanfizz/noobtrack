# Page « Ressources » : qui suivre, le hub des dernières sorties, une vidéo ou un article ouvert. Données fictives.
import json,sys,os,datetime,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed, page_marche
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
def said(i,d,ch,pts,**k): return {'id':i,'date':d.isoformat(),'channel':ch,'title':'Exemple '+i[0],'short':'Il commence à douter.','points':pts,**k}
PB='Le Podcast de la Bourse'
SUM={'videos':[said('bbbbbbbbbbb',today-datetime.timedelta(days=5),PB,[{'theme':'Économie','time':'27:32','at':1652,'name':'Taux','text':'Ils montent.'},{'theme':'Indices','time':'52:03','at':3123,'name':'CAC 40','text':'Il doit tenir.','symbol':'^FCHI'}],titles=[{'time':'09:02','at':542,'label':'Orange','symbol':'ORA.PA','text':'Il n’est pas fan.'}]),
 said('zzzzzzzzzzz',today-datetime.timedelta(days=12),PB,[{'theme':'Économie','time':'1:00','at':60,'name':'Avant','text':'Ancien.'}])]}
D='00:00 TEASER\n01:03 INTRODUCTION\n02:55 PORTEFEUILLE\n04:52 BIOMÉRIEUX\n09:02 ORANGE\n13:40 SAINT-GOBAIN\n18:23 LVMH/ZZTITRE\n1:43:51 BILAN\n1:48:40 CONCLUSION'
YT=[{'title':'BOURSE : exemple','link':'https://www.youtube.com/watch?v=bbbbbbbbbbb','date':(today-datetime.timedelta(days=5)).isoformat()+'T10:00:00Z','text':D,'image':None,'videoId':'bbbbbbbbbbb'}]
CH=[{'title':'Point de marché avec Nicolas Chéron | exemple','link':'https://www.youtube.com/watch?v=ccccccccccc','date':today.isoformat()+'T10:00:00Z','text':'00:00 Introduction\n6:05 Le Top / Flop\n30:50 Actions françaises et étrangères','image':None,'videoId':'ccccccccccc'}]
ART='\n'.join(['Une semaine calme, l’IA occupe encore le marché.']*30+['Safran','Personnellement, j’ai allégé ma position d’un tiers.','Saint-Gobain','Je garde ma ligne, je crois au dossier depuis longtemps.','#Conclusion'])
SUB=[{'title':'Point Hebdo libre','link':'https://exemple.substack.com/p/libre','date':today.isoformat()+'T08:00:00Z','text':ART,'image':None},{'title':'Point Hebdo payant','link':'https://exemple.substack.com/p/payant','date':(today-datetime.timedelta(days=3)).isoformat()+'T08:00:00Z','text':'Le début seulement.\nRead more','image':None}]
POL={'title':'Les privilèges','link':'https://www.youtube.com/watch?v=ppppppppppp','date':today.isoformat()+'T09:00:00Z','text':'','image':None,'videoId':'ppppppppppp'}
YT.append(POL)
TR=[{'title':f'Exemple du jour {k}','link':f'https://www.youtube.com/watch?v=ttttttttt{k:02d}','date':(today-datetime.timedelta(days=k)).isoformat()+'T07:00:00Z','text':"0:00 Actualités de l'#or #gold\n4:40 #SP500 #NASDAQ100\n6:24 #bitcoin" if k else '','image':None,'videoId':f'ttttttttt{k:02d}'} for k in range(7)]
PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
def chaine(r):
    u=json.loads(r.request.post_data or '{}').get('url','')
    js(r,{'name':'tradosaure','id':'UClSImOiHLLq8OyLYplqGY6w'} if 'tradosaure' in u else {'error':'Cette chaîne n’existe pas sur YouTube. Vérifie l’adresse.'})
def flux(r):
    u=r.request.post_data or ''; js(r,{'items':YT if 'UULFThl4' in u else CH if 'UULVq0zi' in u else TR if 'UULFlSIm' in u else SUB} if 'substack' in u or any(k in u for k in ('UULFThl4','UULVq0zi','UULFlSIm')) else {'error':'Le site a répondu 404.'})
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=br.new_context(viewport={'width':1440,'height':1000},permissions=['clipboard-read','clipboard-write']); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: js(r,{}))
    pg.route('**/api/historique',hist); pg.route('**/api/flux',flux); pg.route('**/api/chaine',chaine); pg.route('**/api/vignette',lambda r: js(r,{'image':PNG})); pg.route('**/api/resumes',lambda r: js(r,SUM)); pg.route('**/api/search',lambda r: js(r,{'results':[]}))
    pg.route('**/api/stock-quotes',lambda r: js(r,{'quotes':[{'ticker':t,'price':100,'changePercent':0.4,'currency':'EUR','resolvedSymbol':t} for t in (lambda b: b.get('tickers',[])+b.get('nativeTickers',[]))(json.loads(r.request.post_data or '{}'))]}))
    pg.context.route('**://www.youtube-nocookie.com/**',lambda r: r.fulfill(status=200,content_type='text/html',body='lecteur'))
    try:
        seed(pg)
        pg.get_by_role('button',name='Ressources').first.click(); start=pg.get_by_role('region',name='Qui suivre'); start.wait_for()
        res['au début : personne de suivi, quatre idées']=start.get_by_role('button',name='Suivre ').count()==4 and pg.get_by_role('region',name='Les dernières sorties').count()==0
        hub=pg.get_by_role('region',name='Les dernières sorties'); who=pg.get_by_role('group',name='Ceux que tu suis')
        start.get_by_role('button',name='Suivre Le Podcast de la Bourse').click(); hub.get_by_role('button',name='BOURSE : exemple').wait_for()
        def add(): who.get_by_role('button',name='Ajouter').click(); return pg.get_by_role('dialog',name='Ajouter quelqu’un')
        d=add(); d.get_by_role('button',name='Suivre Nicolas Chéron').click(); d.get_by_role('button',name='Suivre Marc Bond').click()
        ad=d.get_by_label('Colle l’adresse'); ad.fill('youtube.com/@nexistepas'); d.get_by_role('button',name='Ajouter',exact=True).click(); d.get_by_text('n’existe pas sur YouTube').wait_for()
        res['adresse inconnue expliquée']=True
        ad.fill('https://www.youtube.com/@tradosaure'); d.get_by_role('button',name='Ajouter',exact=True).click(); d.get_by_text('Tradosaure est dans ta liste').wait_for()
        res['ajout par adresse, coché dans les idées']=d.get_by_role('button',name='Ne plus suivre Tradosaure').count()==1
        pg.keyboard.press('Escape'); hub.get_by_role('button',name='Exemple du jour 0').wait_for(); pg.wait_for_timeout(500); h=norm(hub.inner_text())
        res['hub : tout le monde']=all(x in h for x in ('BOURSE : exemple','Point de marché avec Nicolas Chéron','Point Hebdo libre','Tradosaure · aujourd’hui'))
        res['hub : 6 par personne, le reste sur demande']=h.count('Exemple du jour')==6 and pg.get_by_role('button',name='Voir les 11 sorties').count()==1
        res['hub : hors bourse écarté']='privilèges' not in h
        yt=norm(hub.get_by_role('button',name='BOURSE : exemple').inner_text()); res['hub : nouveau, résumé, tes titres']='nouveau' in yt and 'résumé' in yt and '1 à toi' in yt
        res['hub : images des vidéos']=hub.locator('img[src^="data:image/png"]').count()==8
        an=pg.get_by_role('region',name='Ses dernières analyses'); res['analyses : seulement sur sa page']=an.count()==0
        who.get_by_role('button',name='Podcast').click(); an.locator('svg rect').first.wait_for(); a=norm(an.inner_text())
        res['analyses : ton titre d’abord, date et minute']=a.index('Saint-Gobain')<a.index('bioMérieux') and '▶ 04:52' in a and 'Dans tes titres' in a
        res['analyses : ses zones et sa phrase']='au-dessus de sa zone 64 – 69 €' in a and 'Il n’est pas fan.' in a
        an.get_by_role('button',name='Orange').click(); pg.get_by_role('region',name='Graphique').wait_for()
        res['analyses : la vidéo au bon moment, son graphique']='bbbbbbbbbbb?start=542' in (pg.locator('iframe').get_attribute('src') or '') and 'Orange' in norm(pg.get_by_role('region',name='Graphique').inner_text())
        pg.get_by_role('button',name='Toutes les sorties').click(); an.wait_for(); res['analyses : retour sur sa page']=True
        pg.evaluate("localStorage.removeItem('noobtrack-vus')")
        who.get_by_role('button',name='Tradosaure').click(); pg.wait_for_timeout(200); h=norm(hub.inner_text())
        res['un rond : cette personne seulement']=h.count('Exemple du jour')==7 and 'BOURSE' not in h
        hub.get_by_role('button',name='Exemple du jour 1').click(); pa=pg.get_by_role('region',name='Les parties de la vidéo'); pa.wait_for(); t=norm(pa.inner_text())
        res['autre chaîne : ses parties, sans promettre de résumé']='SP500 · NASDAQ100' in t and '#' not in t and pg.get_by_role('region',name='Le marché en résumé').count()==0
        pa.get_by_role('button',name='SP500').click(); pg.wait_for_timeout(500); res['partie : l’indice dont il parle']='S&P 500' in norm(pg.get_by_role('region',name='Graphique').inner_text())
        ot=pg.get_by_role('region',name='Les autres sorties'); res['dessous : une sortie de chacun des autres']=ot.get_by_role('button').count()==3 and 'Tradosaure' not in ot.inner_text()
        back=lambda: (pg.get_by_role('button',name='Toutes les sorties').click(), hub.wait_for()); back()
        hub.get_by_role('button',name='Exemple du jour 0').click(); pa.wait_for(); res['vidéo sans parties : lisible quand même']='Depuis le début' in pa.inner_text() and pg.locator('iframe').count()==1
        back(); res['vu : plus de « nouveau »']='nouveau' not in norm(hub.get_by_role('button',name='Exemple du jour 0').inner_text())
        pg.get_by_role('button',name='Ne plus suivre').click(); pg.wait_for_timeout(300); res['ne plus suivre']='Exemple du jour' not in hub.inner_text() and who.get_by_role('button',name='Tradosaure').count()==0
        def tab(n):
            if pg.get_by_role('button',name='Toutes les sorties').count(): back()
            hub.get_by_role('button',name=n).click(); pg.wait_for_timeout(700)
        src=lambda: pg.locator('iframe').get_attribute('src') or ''
        tab('BOURSE : exemple'); pg.wait_for_timeout(1000)
        body=lambda: norm(pg.locator('main').inner_text()) if pg.locator('main').count() else norm(pg.locator('body').inner_text()); ch=lambda: norm(pg.get_by_role('region',name='Graphique').inner_text())
        li=pg.get_by_role('region',name='5 titres dans cette vidéo'); t=norm(li.inner_text())
        res['liste à côté de la vidéo, thèmes à part']='bioMérieux' in t and 'Orange' in t and 'Bilan' not in t
        res['ouvre sur le résumé, sans lancer la vidéo']='bbbbbbbbbbb?start=1652' in src() and 'autoplay' not in src() and 'Dans tes titres' in t and pg.get_by_role('button',name='5 titres').count()==1
        li.get_by_role('button',name='Saint-Gobain').click(); pg.wait_for_timeout(700)
        res['son graphique dessous']='Saint-Gobain' in ch() and 'une bougie = 1 mois' in ch()
        li.get_by_role('button',name='Orange').click(); pg.wait_for_timeout(700)
        res['clic : la vidéo saute au moment et se lance']='start=542' in src() and 'autoplay=1' in src() and 'Orange' in ch()
        said_o=body(); pg.get_by_role('button',name='Suivant : Saint-Gobain').click(); pg.wait_for_timeout(500)
        res['ce qu’il en dit']='Il n’est pas fan.' in said_o
        res['suivant']='start=820' in src()
        res['déjà vu coché']='✓' in norm(li.get_by_role('button',name='Orange').inner_text())
        li.get_by_role('button',name='Zztitre').click(); pg.wait_for_timeout(300)
        res['titre inconnu expliqué']='n’a pas été trouvé' in ch()
        li.get_by_role('button',name='bioMérieux').click(); pg.wait_for_timeout(600)
        pg.get_by_role('button',name='+ Suivre ce titre').click(); pg.wait_for_timeout(300)
        res['suivi dans la watchlist']='BIM.PA' in (pg.evaluate("localStorage.getItem('noobtrack-watchlist')") or '') and 'Dans ta watchlist' in norm(li.inner_text())
        pg.get_by_role('button',name='Fiche complète').click(); pg.wait_for_timeout(1200)
        res['fiche complète']=pg.get_by_role('dialog').get_by_role('tab',name='Entreprise').count()==1
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        card=pg.get_by_role('region',name='Le marché en résumé'); ct=norm(card.inner_text())
        res['résumé : phrase, thèmes, minutes']='Il commence à douter' in ct and 'Économie' in ct and '27:32' in ct and 'sous-titres automatiques' in ct
        card.get_by_role('button',name='CAC 40').click(); pg.wait_for_timeout(800)
        res['résumé : clic, la vidéo y va et l’indice s’affiche']='start=3123' in src() and 'CAC 40' in ch() and 'Suivre' not in ch()
        card.get_by_role('button',name='Taux').click(); pg.wait_for_timeout(400)
        res['résumé : sans indice, pas de graphique']='start=1652' in src() and pg.get_by_role('region',name='Graphique').count()==0
        res['vidéo d’avant repliée, liens YouTube']='Résumé du' in ct and card.locator('a[href*="v=zzzzzzzzzzz&t=60s"]').count()==1
        li.get_by_role('button',name='Orange').click(); pg.wait_for_timeout(400); res['retour à un titre']='start=542' in src() and 'Orange' in ch()
        tab('Point de marché avec'); res['mardi sans résumé : c’est dit']='pas encore écrit' in norm(pg.get_by_role('region',name='Le marché en résumé').inner_text())
        pa=pg.get_by_role('region',name='Les parties de la vidéo')
        pa.get_by_role('button',name='Actions françaises').click(); pg.wait_for_timeout(700)
        res['mardi : partie et graphique au choix']='ccccccccccc?start=1850' in src() and 'Saint-Gobain' in ch()
        pg.get_by_role('button',name='CAC 40',exact=True).click(); pg.wait_for_timeout(500)
        res['mardi : indice sans fiche']='CAC 40' in ch() and 'Fiche complète' not in ch()
        clip=lambda x: pg.evaluate('x=>navigator.clipboard.writeText(x)',x); how=pg.get_by_role('region',name='De quelles actions parle-t-il')
        clip('bonjour'); how.get_by_role('button',name='Trouver ses titres').click(); pg.wait_for_timeout(300)
        res['mardi : rien copié, expliqué']='Copie d’abord' in norm(how.inner_text())
        TR='0:00\nbonsoir à tous et bienvenue dans ce point de marché\n6:10\non commence par safran et ses résultats\n12:05\npuis saint-gobain'
        clip(TR); how.get_by_role('button',name='Trouver ses titres').click(); pg.wait_for_timeout(900); l2=pg.get_by_role('region',name='2 titres dans cette vidéo')
        res['mardi : mêmes titres à la minute']='Safran' in norm(l2.inner_text()) and 'ccccccccccc?start=725' in src()
        l2.get_by_role('button',name='Safran').click(); pg.wait_for_timeout(500); res['mardi : saute à Safran']='start=370' in src()
        l2.get_by_role('button',name='Revenir aux parties').click(); pg.wait_for_timeout(300)
        res['mardi : retour aux parties']=pg.get_by_role('region',name='Les parties de la vidéo').count()==1
        pg.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:()=>Promise.reject()}})")
        how.get_by_role('button',name='Trouver ses titres').click(); how.get_by_role('textbox').fill(TR); pg.wait_for_timeout(500)
        res['presse-papiers refusé : collé à la main']=l2.count()==1
        tab('Point Hebdo libre'); ar=pg.get_by_role('region',name='Article',exact=True); at=norm(ar.inner_text())
        res['article : thèmes, convictions, ton titre']='Intelligence artificielle' in at and 'allégé ma position' in at and 'Tes titres dans cet article' in at
        ar.get_by_role('button',name='Safran').click(); pg.wait_for_timeout(900)
        res['article : phrase et graphique sur la page']='allégé ma position' in norm(pg.get_by_role('region',name='Ce qu’il en dit').inner_text()) and 'Safran' in ch() and pg.get_by_role('dialog').count()==0
        pg.get_by_role('button',name='Retour à l’article').click(); pg.wait_for_timeout(300); res['retour à l’article']='Ses thèmes' in norm(ar.inner_text())
        tab('Point Hebdo payant')
        ar.get_by_role('button',name='Coller l’article').click(); ar.get_by_role('textbox').fill('LVMH\nJe n’aime pas cette valeur en ce moment, je préfère attendre un peu avant de regarder.\nAirbus\nRien de neuf.'); pg.wait_for_timeout(500); at=norm(ar.inner_text())
        res['article payant : collé puis lu']='Je n’aime pas cette valeur' in at and 'Airbus' in at
        res['texte collé non gardé en entier']='Rien de neuf' not in (pg.evaluate("localStorage.getItem('noobtrack-articles-lus')") or '')
        page_marche(pg,'Semaine'); pg.wait_for_timeout(1500)
        w=pg.get_by_role('region',name='Les titres de la vidéo du vendredi')
        res['semaine : titres sans variation']='LVMH' in w.inner_text() and '%' not in w.inner_text()
        w.get_by_role('button',name='LVMH').click(); pg.wait_for_timeout(500)
        res['semaine : ouvre la vidéo']='start=1103' in (src())
        # YouTube en panne (503) : la dernière vidéo connue reste, avec ses titres
        down={'v':True}
        pg.route('**/api/flux',lambda r: js(r,{'error':'Le site a répondu 503.'}) if down['v'] and 'youtube' in (r.request.post_data or '') else flux(r))
        go=lambda: (pg.reload(), pg.wait_for_timeout(1500), pg.get_by_role('button',name='Ressources').first.click(), pg.wait_for_timeout(2500))
        go(); t=body(); res['listes gardées, panne expliquée']='dernières vidéos connues' in t and who.get_by_role('button').count()==5; tab('BOURSE : exemple'); t=body()
        res['panne : dernière vidéo lue, avec ses 5 titres']= 'bbbbbbbbbbb' in src() and '5 titres' in t
        tab('Point de marché avec'); res['panne : point du mardi gardé']='ccccccccccc' in src()
        # Avant de pouvoir choisir : qui se servait déjà de la page garde les deux chaînes et Marc Bond
        pg.evaluate("for (const k of ['noobtrack-sorties','noobtrack-chaines','noobtrack-lectures']) localStorage.removeItem(k)"); go(); t=body()
        res['mise à jour : la page garde ce qu’elle montrait']=all(x in norm(who.inner_text()) for x in ('Le Podcast de la Bourse','Nicolas Chéron','Marc Bond'))
        res['panne, jamais lue : vidéo du dernier résumé']='Exemple b' in t
        down['v']=False; go(); res['YouTube revenu : plus de message']='dernières vidéos connues' not in body() and 'BOURSE : exemple' in body()
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
