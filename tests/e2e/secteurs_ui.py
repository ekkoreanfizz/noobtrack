# Page « Secteurs » : périodes, zones, carte, fiche, tableau, valorisations. Données fictives.
import json,sys,os,datetime; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seed import seed
from playwright.sync_api import sync_playwright
res={}; errs=[]; today=datetime.date.today(); asked=[]
def norm(t): return t.replace('\u202f',' ').replace('\xa0',' ')
def js(r,b,s=200): r.fulfill(status=s,content_type='application/json',body=json.dumps(b))
UP={'STN.PA':(-5,8),'STP.PA':(5,-6),'XLK':(-5,9),'EUDF.DE':(0,12),'MC.PA':(0,-20),'RMS.PA':(0,-20),'CFR.SW':(0,-20),'KER.PA':(0,-20),'MONC.MI':(0,-20)}
def hist(r):
    out={}
    for t in json.loads(r.request.post_data or '{}').get('tickers',[]):
        a,b=UP.get(t,(0,0)); pts=[]
        for k in range(800,-1,-1):
            c=100 if k>=60 else 100+a*(60-k)/30 if k>=30 else (100+a)*(1+b/100*(30-k)/30)
            pts.append({'date':(today-datetime.timedelta(days=k)).isoformat(),'close':c,'high':c,'low':c,'volume':1000})
        out[t]={'currency':'EUR','points':pts}
    js(r,{'results':out})
S=['Technologie','Santé','Finance','Industrie','Conso. cyclique','Conso. de base','Énergie','Matériaux','Communication','Services publics','Immobilier']
VAL={'values':{'Marché':{'forward':10,'book':2,'trailing':10},**{s:{'forward':3 if s=='Énergie' else 10,'book':0.7 if s=='Énergie' else 2,'trailing':10} for s in S}},'date':today.isoformat()}
down={'on':False}
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def quotes(r):
    b=json.loads(r.request.post_data or '{}'); ts=(b.get('nativeTickers') or [])
    js(r,{'quotes':[{'ticker':t,'nativePrice':10,'nativeCurrency':'EUR','changePercent':{'EUDF.DE':4.0,'STN.PA':3.0,'STP.PA':-2.0}.get(t,1.0),'marketTime':now} for t in ts]})
def val(r):
    asked.append(json.loads(r.request.post_data)['zone']); js(r,{'error':'x'},502) if down['on'] else js(r,VAL)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror',lambda e: errs.append(str(e)[:300]))
    pg.route('**/api/**',lambda r: js(r,{})); pg.route('**/api/historique',hist); pg.route('**/api/secteurs-valeur',val); pg.route('**/api/stock-quotes',quotes)
    try:
        seed(pg)
        nav=lambda: (pg.get_by_role('button',name='Secteurs',exact=True).first.click(), pg.wait_for_timeout(900))
        nav()
        band=pg.get_by_role('region',name='Les secteurs en bref'); tab=pg.get_by_role('region',name='Tous les secteurs')
        t=norm(band.inner_text())
        res['phrase']='L’énergie repart. Les matériaux décrochent.' in t and 'ce mois-ci contre le mois d’avant' in t
        res['moins cher dans le bandeau']='Moins chers que d’habitude\nL’énergie' in t.replace('\n\n','\n')
        res['11 secteurs, 5 périodes']=tab.locator('tbody tr').count()==11 and all(tab.get_by_role('button',name=x,exact=True).count()==1 for x in ['1S','1M','3M','6M','1A'])
        row=norm(tab.locator('tbody tr').first.inner_text())
        res['énergie en premier, +8 sur 1M']='Énergie' in row and '+8,0' in row and 'Moins cher' in row
        res['ta part réelle']='%' in norm(tab.locator('tbody tr',has_text='Industrie').inner_text())
        sheet=lambda: norm(pg.get_by_role('region',name='Fiche du secteur').inner_text())
        res['fiche : énergie d’abord, avec graduations']='↗ Repart' in sheet() and '+8,0 pts ce mois-ci' in sheet() and '0 %' in sheet()
        big=pg.get_by_role('region',name='Les plus gros mouvements'); t=norm(big.inner_text())
        res['gros mouvements, famille entre parenthèses']='Défense (Industrie)' in t and '+12,0' in t and 'Luxe (Conso)' in t and '−20,0' in t
        big.get_by_role('button',name='Défense').click(); pg.wait_for_timeout(200)
        every=pg.get_by_role('region',name='Tout le détail'); t=norm(every.inner_text())
        res['tout le détail : 11 secteurs, défense ouverte']=every.get_by_role('region').count()==11 and 'WisdomTree' in t and 'Marché 0,0 %' in t.replace('+','')
        every.get_by_role('button',name='Luxe').click(); t=norm(every.inner_text()); res['une seule courbe à la fois']='Hermès' in t and 'WisdomTree' not in t
        every.get_by_role('button',name='Luxe').click(); res['un 2e clic referme']='Hermès' not in norm(every.inner_text())
        pg.get_by_role('button',name='Grands secteurs').click(); res['retour aux grands secteurs']=tab.count()==1 and every.count()==0
        tab.get_by_role('button',name='Santé',exact=True).click(); res['clic sur un secteur']='brevets' in sheet()
        pg.get_by_role('combobox',name='Secteur').select_option('Finance'); res['liste déroulante']='banques' in sheet()
        pg.locator('svg g',has_text='Matériaux').last.click(); res['clic sur la carte']='mines' in sheet()
        tab.get_by_role('button',name='1A',exact=True).click(); pg.wait_for_timeout(200)
        res['période du tableau = toute la page']='sur 1 an contre l’année d’avant' in norm(band.inner_text()) and pg.get_by_role('group',name='Période').get_by_role('button',name='1A').get_attribute('aria-pressed')=='true'
        pg.get_by_role('button',name='États-Unis').click(); pg.wait_for_timeout(900)
        res['États-Unis']='États-Unis' in norm(band.inner_text()) and 'hors dividendes' in norm(tab.inner_text())
        pg.reload(); pg.wait_for_timeout(1200); nav()
        res['zone et période retenues']='États-Unis · sur 1 an' in norm(band.inner_text())
        res['valorisations lues une fois par zone']=asked==['europe','us']
        pg.evaluate("localStorage.removeItem('noobtrack-secteurs-valeur')"); down['on']=True; pg.reload(); pg.wait_for_timeout(1200); nav()
        res['valorisations en panne : le reste marche']='Pas lu pour l’instant' in norm(band.inner_text()) and tab.locator('tbody tr').count()==11 and 'non lu' in sheet()
        pg.get_by_role('button',name='Marché du jour',exact=True).first.click(); pg.wait_for_timeout(900)
        d=pg.get_by_role('region',name='Secteurs devant et derrière').get_by_role('region',name='Europe'); t=norm(d.inner_text())
        res['marché du jour : version courte']='tout le marché +1,0 %' in t and 'Énergie +2,0' in t and 'Matériaux −3,0' in t and 'Défense (Industrie)' in t and '+3,0' in t
        d.get_by_role('button',name='Défense').click(); pg.wait_for_timeout(900); t=norm(pg.get_by_role('region',name='Tout le détail').inner_text())
        res['clic : la courbe dans Secteurs, Europe, 1S']='WisdomTree' in t and pg.get_by_role('button',name='Europe',exact=True).get_attribute('aria-pressed')=='true' and pg.get_by_role('button',name='1S',exact=True).get_attribute('aria-pressed')=='true'
        pg.get_by_role('button',name='Marché de la semaine',exact=True).first.click(); pg.wait_for_timeout(900)
        w=pg.get_by_role('region',name='Secteurs devant et derrière').get_by_role('region',name='Europe'); t=norm(w.inner_text())
        res['semaine : version courte']='depuis lundi' in t and 'Luxe (Conso)' in t and 'Défense (Industrie)' in t
        w.get_by_role('button',name='Voir tous les secteurs').click(); pg.wait_for_timeout(600); res['voir tous les secteurs']=pg.get_by_role('region',name='Tout le détail').count()==1
        nav(); pg.get_by_role('button',name='Marché du jour',exact=True).first.click(); nav(); res['retour normal ensuite']=tab.count()==1
        pg.route('**/api/historique',lambda r: js(r,{},500)); pg.reload(); pg.wait_for_timeout(1200); nav()
        res['cours en panne : message']=pg.get_by_text('Les cours des secteurs n’ont pas pu être lus').count()==1
    except Exception as e: errs.append(str(e)[:400])
    br.close()
for k,v in res.items(): print('OK' if v else 'KO',k)
for e in errs: print('KO erreur',e)
