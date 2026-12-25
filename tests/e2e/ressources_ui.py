# 1.9.5 : page « Ressources » (vidéo du vendredi, titres analysés, point du mardi, lectures). Données fictives.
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
def flux(r):
    u=r.request.post_data or ''; js(r,{'items':YT if 'UULFThl4' in u else CH if 'UULVq0zi' in u else SUB})
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=br.new_context(viewport={'width':1440,'height':1000},permissions=['clipboard-read','clipboard-write']); pg=ctx.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: js(r,{}))
    pg.route('**/api/historique',hist); pg.route('**/api/flux',flux); pg.route('**/api/resumes',lambda r: js(r,SUM)); pg.route('**/api/search',lambda r: js(r,{'results':[]}))
    pg.route('**/api/stock-quotes',lambda r: js(r,{'quotes':[{'ticker':t,'price':100,'changePercent':0.4,'currency':'EUR','resolvedSymbol':t} for t in (lambda b: b.get('tickers',[])+b.get('nativeTickers',[]))(json.loads(r.request.post_data or '{}'))]}))
    pg.context.route('**://www.youtube-nocookie.com/**',lambda r: r.fulfill(status=200,content_type='text/html',body='lecteur'))
    try:
        seed(pg)
        pg.get_by_role('button',name='Ressources').first.click(); pg.wait_for_timeout(3000)
        tab=lambda n: (pg.get_by_role('tab',name=n).click(), pg.wait_for_timeout(700)); src=lambda: pg.locator('iframe').get_attribute('src') or ''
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
        tab('Le point du mardi'); res['mardi sans résumé : c’est dit']='pas encore écrit' in norm(pg.get_by_role('region',name='Le marché en résumé').inner_text())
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
        tab('Mes lectures'); ar=pg.get_by_role('region',name='Article',exact=True); at=norm(ar.inner_text())
        res['article : thèmes, convictions, ton titre']='Intelligence artificielle' in at and 'allégé ma position' in at and 'Tes titres dans cet article' in at
        ar.get_by_role('button',name='Safran').click(); pg.wait_for_timeout(900)
        res['article : phrase et graphique sur la page']='allégé ma position' in norm(pg.get_by_role('region',name='Ce qu’il en dit').inner_text()) and 'Safran' in ch() and pg.get_by_role('dialog').count()==0
        pg.get_by_role('button',name='Retour à l’article').click(); pg.wait_for_timeout(300); res['retour à l’article']='Ses thèmes' in norm(ar.inner_text())
        pg.get_by_role('region',name='Mes lectures').get_by_role('button',name='Point Hebdo payant').click(); pg.wait_for_timeout(300)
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
        go(); t=body()
        res['panne : dernière vidéo lue, avec ses 5 titres']='dernière connue' in t and 'bbbbbbbbbbb' in src() and '5 titres' in t
        tab('Le point du mardi'); res['panne : point du mardi gardé']='ccccccccccc' in src()
        pg.evaluate("localStorage.removeItem('noobtrack-derniere-video')"); go(); t=body()
        res['panne, jamais lue : vidéo du dernier résumé']='dernière connue' in t and 'youtube-nocookie.com/embed/' in src() and 'titre' in t
        down['v']=False; go(); res['YouTube revenu : plus de message']='dernière connue' not in body() and 'bbbbbbbbbbb' in src()
    except Exception as e: errs.append('exception '+str(e)[:400])
    res['aucune erreur de page']=not errs
    for n,v in res.items(): print(('OK ' if v else 'KO ')+n)
    for e in errs: print('  ',e)
    br.close()
