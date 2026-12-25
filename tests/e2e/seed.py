import os
import json
H=[('Amundi MSCI World Swap','CW8.PA','FR0010756098',80,40.99,40.93,'ETF',None),('Amundi STOXX Europe 600 Insurance','INS.PA','LU1834987973',17,90.65,105.20,'ETF',None),('Saint-Gobain','SGO.PA','FR0000125007',16,77.46,75.08,'Action',('Industrie','France')),('Amundi CAC 40','CACC.PA','FR0013380607',25,41.79,42.69,'ETF',None),('Amundi PEA Emergent ESG','PAEEM.PA','FR0013412020',25,32.43,33.52,'ETF',None),('BESI','BESI.AS','NL0012866412',5,154.52,142.70,'Action',('Technologie','Pays-Bas')),('Veolia','VIE.PA','FR0000124141',15,33.47,36.37,'Action',(None,'France')),('Amundi PEA Eau','AWAT.PA','FR0011882364',15,32.50,34.36,'ETF',None)]
def seed(pg, empty_click=True):
    pg.goto('http://localhost:5173/'); pg.wait_for_timeout(300)
    for _ in range(3):  # a write scheduled by the previous page can land after clear(): retry
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800)
        if pg.get_by_role('button',name='Commencer',exact=False).count(): break
    pg.get_by_role('button',name='Commencer',exact=False).first.click(); pg.wait_for_timeout(400)
    st=json.loads(pg.evaluate("localStorage.getItem('fin-tracker-v2')")); y=str(st['currentYear']); s=st['years'][y]
    s['brokerEnvelopes']=[{'id':'pea1','name':'PEA','kind':'PEA','cash':2498.08,'brokerId':'boursobank_decouverte'}]
    hs=[];orders=[]
    for i,(n,t,isin,q,pr,px,typ,sc) in enumerate(H):
        h=dict(id=f'h{i}',name=n,ticker=t,isin=isin,type=typ,sectors=[],regions=[],qty=0,pru=0,price=px,dividend=0,envelopeId='pea1')
        if sc: h['sector']=sc[0]; h['country']=sc[1]
        if t=='CW8.PA': h['exposure']=None
        hs.append(h)
        orders.append(dict(id=f'o{i}',envelopeId='pea1',ticker=t,name=n,isin=isin,side='buy',qty=q,price=pr,fees=0,ttf=0,date=f'{y}-06-0{1+i%8}'))
    s['holdings']=hs; s['brokerOrders']=orders
    s['realEstateAssets']=[{'id':'rp','name':'Appartement','kind':'Résidence principale','estimatedValue':264000,'purchasePrice':230000,'purchaseDate':'2022-05-01','monthlyRent':0,'monthlyCharges':120,'loanInitialCapital':200000,'loanRate':1.5,'loanDurationMonths':300,'loanMonthlyPayment':799.87,'loanMonthlyInsurance':30,'remainingCredit':168713}]
    s['incomeSources']=[{'id':'i1','name':'Salaire','amount':3000}]
    s['budgetExpenses']=[{'id':'e1','name':'Électricité','category':'Énergie','kind':'fixe','amount':80}]
    s['budgetSavings']=[{'id':'s1','name':'PEA','amount':300},{'id':'s2','name':'Livret A','amount':200}]
    s['savingsAccounts']=[{'id':'la','name':'Livret A','rate':1.7,'ceiling':22950,'balance':8000,'isPreset':True,'presetKey':'livretA'},{'id':'ld','name':'LDDS','rate':1.7,'ceiling':12000,'balance':3610,'isPreset':True,'presetKey':'ldds'}]
    s['savingsDeposits']=[{'id':'d1','accountId':'la','amount':5800,'date':f'{y}-03-01'}]
    s['dcaSchedules']=[{'id':'dca1','envelopeId':'pea1','amount':200,'frequency':'monthly','dayOfMonth':28,'active':True,'lastRun':None}]
    pg.evaluate("(v)=>localStorage.setItem('fin-tracker-v2',v)", json.dumps(st)); pg.reload(); pg.wait_for_timeout(1500)
    return y


def show_all_dash(pg):
    """1.9.0: the overview hides its extra cards at first (« Personnaliser »): show them all for the tests that use them."""
    pg.evaluate("localStorage.setItem('noobtrack-dashboard-layout', JSON.stringify({order: [], hidden: [], v: 190}))")
    pg.reload(); pg.wait_for_timeout(1200)


def show_all_invest(pg):
    """Cartes d'Investissements masquées au départ (réalisé, recoupement, dividendes, courbe) : les afficher toutes."""
    pg.evaluate("""() => { localStorage.setItem('noobtrack-invest-layout', JSON.stringify({ order: [], hidden: [] }));
      for (const v of ['190', '1923']) localStorage.setItem('noobtrack-invest-layout-' + v, '1'); }""")
    pg.reload(); pg.wait_for_timeout(1200)


def page_marche(pg, onglet):
    """Page « Marché » du menu, puis son onglet : Jour, Semaine ou Agenda (1.9.23)."""
    pg.locator('aside nav button').filter(has=pg.locator('span:text-is("Marché")')).click()
    pg.get_by_role('tablist', name='Marché').get_by_role('tab', name=onglet).click()
