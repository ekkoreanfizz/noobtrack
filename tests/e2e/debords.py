"""Cherche les textes qui sortent de leur case, qui se marchent dessus ou qui sont coupés, sur la page affichée."""

# Une « case » = le premier parent qui a un fond, une bordure ou qui coupe ce qui dépasse.
SCAN = r"""()=>{
const Z=Number(document.documentElement.style.zoom)||1, out=[], seen=new Set(), leaves=[];
const top=[...document.querySelectorAll('[role=dialog]')].filter(e=>e.offsetParent!==null||e.getClientRects().length).pop();
const root=top||document.querySelector('main')||document.body;
const clean=t=>t.replace(/\s+/g,' ').trim(), amount=t=>/\d/.test(t)&&/[€$%]/.test(t);
const say=(kind,e,t,px)=>{const k=kind+'|'+clean(t).slice(0,60); if(seen.has(k))return; seen.add(k); out.push({kind,text:clean(t).slice(0,60),px:Math.round(px*10)/10,case:clean((e.closest('section,[role=region],tr,li')||e).innerText||'').slice(0,50)})};
const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
for(let n;n=w.nextNode();){
  const t=n.data; if(!t.trim()) continue; const e=n.parentElement, cs=getComputedStyle(e);
  if(!e.checkVisibility({opacityProperty:true,visibilityProperty:true})||e.closest('.sr-only,option,script,style,[data-ghost]')) continue;
  const r=document.createRange(); r.selectNodeContents(n); const rs=[...r.getClientRects()].filter(b=>b.width>1&&b.height>1); if(!rs.length) continue;
  const L=Math.min(...rs.map(b=>b.left)), R=Math.max(...rs.map(b=>b.right)), svg=e.closest('svg');
  if(svg){const b=svg.getBoundingClientRect(); if((R-b.right>2||b.left-L>2)&&getComputedStyle(svg).overflow!=='visible') say('coupé (graphique)',svg.parentElement,t,Math.max(R-b.right,b.left-L)/Z); continue}
  let cut=false, scroll=false, first=true;
  for(let p=e;p&&p!==root.parentElement;p=p.parentElement){
    const s=getComputedStyle(p); if(s.display==='inline'){continue}
    const b=p.getBoundingClientRect(), clip=s.overflowX!=='visible', bord=parseFloat(s.borderRightWidth)>0&&s.borderRightStyle!=='none'&&!/, 0\)$/.test(s.borderRightColor), fill=s.backgroundColor!=='rgba(0, 0, 0, 0)'||s.backgroundImage!=='none';
    if(s.overflowX==='auto'||s.overflowX==='scroll'){ if(p.scrollWidth>p.clientWidth+1) scroll=true; }
    if(scroll) break;
    const over=Math.max(R-b.right,b.left-L)/Z;
    if(clip&&s.textOverflow==='ellipsis'&&over>0.5){ if(amount(t)) say('montant raccourci « … »',p,t,over); cut=true; break }
    if((clip||bord||fill)&&b.width>4){ if(over>0.5) say(clip?'coupé':'sort de sa case',p,t,over); else if(first&&(bord||fill)&&amount(t)&&parseFloat(s.paddingRight)>=6&&(b.right-R)/Z<parseFloat(s.paddingRight)-1.5) say('touche presque le bord',p,t,(b.right-R)/Z); if(over>0.5){cut=true;break} first=false }
    if(s.position==='fixed') break;
  }
  if(!cut&&!scroll) for(const b of rs) leaves.push({e,b,t});
}
// Deux textes l'un sur l'autre
const hid=x=>{const b=x.b,X=b.left+b.width/2,Y=b.top+b.height/2;return false};
leaves.sort((a,b)=>a.b.top-b.b.top);
const pos=e=>{for(;e&&e!==root;e=e.parentElement){const s=getComputedStyle(e);if(s.position==='absolute'||s.position==='fixed'||s.position==='sticky')return e}return null};
for(let i=0;i<leaves.length;i++) for(let j=i+1;j<leaves.length&&leaves[j].b.top<leaves[i].b.bottom-3;j++){
  const a=leaves[i],c=leaves[j]; if(a.e===c.e||a.e.contains(c.e)&&a.t===c.t) continue; if(pos(a.e)!==pos(c.e)) continue;
  const ox=Math.min(a.b.right,c.b.right)-Math.max(a.b.left,c.b.left), oy=Math.min(a.b.bottom,c.b.bottom)-Math.max(a.b.top,c.b.top);
  if(ox/Z>2&&oy/Z>5) say('textes l’un sur l’autre',a.e,clean(a.t).slice(0,28)+' ⟷ '+clean(c.t).slice(0,28),ox/Z);
}
const m=root.scrollWidth-root.clientWidth; if(m>1&&getComputedStyle(root).overflowX!=='visible') say('la page dépasse',root,'page',m);
return out}"""


def scan(pg):
    return pg.evaluate(SCAN)


GRAND = 'grand'


def big_state(st, y, k):
    """Données inventées, avec des montants de taille `k` (1 = dizaines de milliers d'euros, 10 = centaines de milliers…)."""
    s = st['years'][y]
    s['savingsAccounts'] = [
        {'id': 'la', 'name': 'Livret A', 'rate': 1.7, 'ceiling': 22950 * k, 'balance': 18765.43 * k, 'isPreset': True, 'presetKey': 'livretA'},
        {'id': 'lep', 'name': 'LEP', 'rate': 2.7, 'ceiling': 10000 * k, 'balance': 9123.45 * k, 'isPreset': True, 'presetKey': 'lep'},
        {'id': 'cel', 'name': 'Compte épargne logement', 'rate': 1.25, 'ceiling': 15300 * k, 'balance': 3210.98 * k, 'isPreset': False}]
    s['savingsDeposits'] = [{'id': f'd{i}', 'accountId': a, 'amount': v * k, 'date': f'{y}-{m:02d}-03'} for i, (a, v, m) in enumerate([('la', 12345.67, 2), ('lep', 6543.21, 5), ('la', -1234.5, 7), ('cel', 2100, 11)])]
    s['savingsDeposits'] += [{'id': 'int', 'accountId': 'la', 'amount': 287.65 * k, 'date': f'{y}-12-20', 'interest': True}]
    for o in s['brokerOrders']: o['qty'] *= 6 * k
    s['brokerEnvelopes'][0].update(cash=12498.08 * k, openedOn='2019-04-12')
    s['brokerEnvelopes'].append({'id': 'cto', 'name': 'Compte-titres ordinaire', 'kind': 'CTO', 'cash': 1234.56 * k})
    s['holdings'].append(dict(id='x1', name='LVMH Moët Hennessy Louis Vuitton', ticker='MC.PA', isin='FR0000121014', type='Action', sector='Conso. cyclique', country='France', sectors=[], regions=[], qty=0, pru=0, price=612.4, dividend=13, envelopeId='cto'))
    s['brokerOrders'] += [dict(id='x1b', envelopeId='cto', ticker='MC.PA', name='LVMH Moët Hennessy Louis Vuitton', isin='FR0000121014', side='buy', qty=30 * k, price=698.7, fees=12.5, ttf=62.9, date=f'{y}-02-02'),
                          dict(id='x1s', envelopeId='cto', ticker='MC.PA', name='LVMH Moët Hennessy Louis Vuitton', isin='FR0000121014', side='sell', qty=12 * k, price=641.2, fees=12.5, ttf=0, date=f'{y}-09-02')]
    s['dividends'] = [{'id': f'dv{i}', 'date': f'{y}-{m:02d}-14', 'envelopeId': 'pea1', 'ticker': t, 'name': n, 'amount': a * k} for i, (m, t, n, a) in enumerate([(5, 'SGO.PA', 'Saint-Gobain', 1211.2), (6, 'VIE.PA', 'Veolia', 1126.5), (11, 'BESI.AS', 'BESI', 1065.4)])]
    s['realEstateAssets'] = [
        {'id': 'rp', 'name': 'Appartement rue des Tilleuls', 'kind': 'Résidence principale', 'estimatedValue': 264000 * k, 'purchasePrice': 230000 * k, 'purchaseDate': '2022-05-01', 'monthlyRent': 0, 'monthlyCharges': 120 * k, 'loanInitialCapital': 200000 * k, 'loanRate': 1.5, 'loanDurationMonths': 300, 'loanMonthlyPayment': 799.87 * k, 'loanMonthlyInsurance': 30 * k, 'remainingCredit': 168713 * k},
        {'id': 'loc', 'name': 'Studio loué', 'kind': 'Investissement locatif', 'estimatedValue': 134500 * k, 'purchasePrice': 121000 * k, 'purchaseDate': '2020-03-01', 'monthlyRent': 685 * k, 'monthlyCharges': 145 * k, 'loanInitialCapital': 110000 * k, 'loanRate': 1.9, 'loanDurationMonths': 240, 'loanMonthlyPayment': 551.4 * k, 'loanMonthlyInsurance': 22 * k, 'remainingCredit': 82345 * k}]
    s['loans'] = [{'id': 'l1', 'name': 'Crédit travaux cuisine', 'kind': 'Travaux', 'loanInitialCapital': 24000 * k, 'loanRate': 4.9, 'loanDurationMonths': 84, 'loanMonthlyPayment': 338.3 * k, 'loanMonthlyInsurance': 6 * k, 'remainingCredit': 17654.32 * k, 'startDate': f'{int(y)-2}-03-01'}]
    s['valuables'] = [{'id': f'v{i}', 'name': n, 'category': c, 'purchaseDate': '2021-06', 'purchasePrice': p * k, 'quantity': q, 'estimates': [{'date': f'{y}-01-10', 'value': e * .9 * k}, {'date': f'{y}-12-01', 'value': e * k}]} for i, (n, c, p, e, q) in enumerate([('Montre automatique acier', 'Montre', 7800, 12450, 1), ('Pièces d’or 20 francs', 'Or / métal physique', 340, 612, 25), ('Cartes de collection scellées', 'Collection', 1450, 3980, 4)])]
    s['employeePlans'] = [{'id': 'pee', 'name': 'PEE Groupe', 'kind': 'PEE', 'manager': 'Amundi', 'balance': 21345.67 * k, 'available': 11234.56 * k, 'balanceDate': f'{y}-06-30'}, {'id': 'perco', 'name': 'PER collectif', 'kind': 'PER collectif', 'manager': 'Amundi', 'balance': 14567.89 * k, 'balanceDate': f'{y}-06-30'}]
    s['employeeMoves'] = [{'id': f'm{i}', 'date': f'{y}-{m:02d}-15', 'planId': p, 'kind': kd, 'amount': a * k} for i, (m, p, kd, a) in enumerate([(3, 'pee', 'interessement', 3456.78), (4, 'pee', 'participation', 2345.67), (6, 'perco', 'versement', 1500), (6, 'perco', 'abondement', 1500)])]
    s['incomeSources'] = [{'id': 'i1', 'name': 'Salaire', 'amount': 4321.09 * k}]
    s['budgetExpenses'] = [{'id': f'e{i}', 'name': n, 'category': c, 'kind': t, 'amount': a * k} for i, (n, c, t, a) in enumerate([('Électricité et gaz', 'Énergie', 'fixe', 184.56), ('Assurances', 'Assurances', 'fixe', 132.1), ('Courses', 'Courses', 'courante', 654.32), ('Restaurants', 'Restaurants', 'courante', 245.8), ('Transports', 'Transports', 'courante', 187.4)])]
    s['budgetSavings'] = [{'id': 's1', 'name': 'PEA', 'amount': 1100 * k, 'target': 'broker:pea1'}, {'id': 's2', 'name': 'Livret A', 'amount': 450 * k, 'target': 'savings:la'}]
    s['realOps'] = []
    for m in range(1, 12):
        for j, (l, a, c, r) in enumerate([('EMPLOYEUR DEMO', 4321.09, 'Revenu', 'VIR'), ('EPICERIE DU MARCHE', -612.4 - 9 * m, 'Courses', 'CARTE'), ('ENERGIE VERTE', -184.56, 'Énergie', 'PRLV SEPA'), ('MOBILE PLUS', -19.99, 'Internet/Tél', 'PRLV SEPA'), ('STREAMFLIX', -13.49, 'Abonnements', 'CARTE'), ('RESTAURANT', -221.35, 'Restaurants', 'CARTE')]):
            s['realOps'].append(dict(id=f'r{m}{j}', key=f'r{m}{j}', date=f'{y}-{m:02d}-{3 + 3 * j:02d}', label=l, raw=f'{r} {l}', amount=round(a * k, 2), category=c))
    s['taxProfile'] = {'income': 51234 * k, 'status': 'salarie', 'couple': False, 'children': 0, 'withheld': 6789 * k, 'perPayment': 2500 * k, 'dons66': 350 * k, 'dons75': 200 * k}
    s['retirement'] = {'age': 38, 'ageYear': int(y), 'leaveAge': 64, 'pension': 1987 * k, 'wanted': 3210 * k}
    s['objective'] = {'label': 'Apport pour une maison', 'target': 150000 * k, 'measure': 'epargne-placements'}
    s['savingsGoal'] = 24000 * k
    return st


def snapshots(y, k):
    out = []
    for m in range(1, 13):
        for d in (1, 8, 15, 22, 28):
            if (m, d) > (12, 22): continue
            x = {'date': f'{y}-{m:02d}-{d:02d}', 'savings': (21000 + m * 800) * k, 'investments': (171000 + m * 2900 + d * 60) * k, 'employeeSavings': (28000 + m * 600) * k, 'realEstate': (135000 + m * 980) * k, 'valuables': 38000 * k, 'loans': -(20000 - m * 200) * k}
            x['total'] = sum(v for n, v in x.items() if n != 'date'); out.append(x)
    return out
