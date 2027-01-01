/**
 * Companies of the same trade, chosen by hand (large ones first): one line per trade, each company on one line only.
 * Used before Yahoo's suggestions, which often miss them or name another trade. Only symbols and names.
 */
const TRADES = `
SU.PA=Schneider Electric|ABBN.SW=ABB|SIE.DE=Siemens|ETN=Eaton Corporation|LR.PA=Legrand|HUBB=Hubbell Incorporated
NEX.PA=Nexans|PRY.MI=Prysmian|5802.T=Sumitomo Electric Industries|5803.T=Fujikura
RXL.PA=Rexel|GWW=W. W. Grainger|FAST=Fastenal|FERG=Ferguson Enterprises
ROK=Rockwell Automation|EMR=Emerson Electric|HON=Honeywell Technologies|6954.T=Fanuc|6861.T=Keyence|6273.T=SMC
AIR.PA=Airbus|BA=Boeing|EMBJ3.SA=Embraer|BBD-B.TO=Bombardier
SAF.PA=Safran|GE=GE Aerospace|RR.L=Rolls-Royce Holdings|RTX=RTX Corporation|MTX.DE=MTU Aero Engines|HWM=Howmet Aerospace
HO.PA=Thales|BA.L=BAE Systems|LDO.MI=Leonardo S.p.a.|RHM.DE=Rheinmetall|SAAB-B.ST=Saab|AM.PA=Dassault Aviation société anonyme|HAG.DE=Hensoldt|KOG.OL=Kongsberg Gruppen
LMT=Lockheed Martin|NOC=Northrop Grumman|GD=General Dynamics|LHX=L3Harris|HII=Huntington Ingalls Industries
DG.PA=Vinci|FGR.PA=Eiffage|EN.PA=Bouygues|ACS.MC=ACS, Actividades de Construcción y Servicios|FER.MC=Ferrovial|SKA-B.ST=Skanska
BVI.PA=Bureau Veritas|SGSN.SW=SGS|ITRK.L=Intertek Group
ALO.PA=Alstom|WAB=Wabtec|KBX.DE=Knorr-Bremse|1766.HK=CRRC
AF.PA=Air France-KLM|LHA.DE=Deutsche Lufthansa|IAG.L=International Consolidated Airlines Group|RYA.IR=Ryanair Holdings
DAL=Delta Air Lines|UAL=United Airlines Holdings|LUV=Southwest Airlines
ADP.PA=Aeroports de Paris|AENA.MC=Aena S.M.E.
CAT=Caterpillar Inc.|6301.T=Komatsu|DE=Deere & Company|6326.T=Kubota|MTU.PA=Manitou BF
VOLV-B.ST=AB Volvo|DTG.DE=Daimler Truck Holding|PCAR=Paccar|CMI=Cummins
KNEBV.HE=KONE|SCHP.SW=Schindler Holding|OTIS=Otis Worldwide
CARR=Carrier Global|TT=Trane Technologies|JCI=Johnson Controls|LII=Lennox International|6367.T=Daikin Industries|NIBE-B.ST=NIBE Industrier
UPS=United Parcel Service|FDX=FedEx|DHL.DE=DHL|2057.HK=ZTO Express (Cayman)
DSV.CO=DSV|KNIN.SW=Kuehne + Nagel International|EXPD=Expeditors International|CHRW=C.H. Robinson
UNP=Union Pacific Corporation|CSX=CSX Corporation|NSC=Norfolk Southern|CP.TO=Canadian Pacific Kansas City|CNR.TO=Canadian National Railway
VIE.PA=Veolia Environnement|WM=Waste Management|RSG=Republic Services|GFL.TO=GFL Environmental|SCHP.PA=Séché Environnement
ENR.DE=Siemens Energy|BE=Bloom Energy|VWS.CO=Vestas Wind Systems|034020.KS=Doosan Enerbility
MAERSK-B.CO=A.P. Møller - Mærsk|9101.T=Nippon Yusen Kabushiki Kaisha|9104.T=Mitsui O.S.K. Lines
SGO.PA=Saint-Gobain|KRX.IR=Kingspan Group|GEBN.SW=Geberit|MAS=Masco
SAND.ST=Sandvik|EPI-A.ST=Epiroc|METSO.HE=Metso|ATCO-A.ST=Atlas Copco
ITW=Illinois Tool Works|PH=Parker Hannifin|DOV=Dover Corporation|IR=Ingersoll Rand|IEX=IDEX Corporation
ASSA-B.ST=ASSA ABLOY|ALLE=Allegion
EXPN.L=Experian|EFX=Equifax|VRSK=Verisk Analytics
REL.L=RELX|WKL.AS=Wolters Kluwer|TRI.TO=Thomson Reuters
ADP=Automatic Data Processing|PAYX=Paychex
FII.PA=Lisi|FGA.PA=Figeac Aero|MRO.L=Melrose Industries
8058.T=Mitsubishi|8001.T=ITOCHU|8031.T=Mitsui|8053.T=Sumitomo|8002.T=Marubeni
RTO.L=Rentokil Initial|ROL=Rollins, Inc.|CTAS=Cintas|ELIS.PA=Elis
XYL=Xylem Inc.|PNR=Pentair|VLTO=Veralto
EL.PA=EssilorLuxottica|ALC.SW=Alcon|COO=Cooper Companies (The)|7741.T=HOYA
SAN.PA=Sanofi|NOVN.SW=Novartis|ROP.SW=Roche Holding|AZN.L=AstraZeneca|GSK.L=GSK|BAYN.DE=Bayer
PFE=Pfizer|MRK=Merck & Co.|BMY=Bristol Myers Squibb|ABBV=AbbVie|JNJ=Johnson & Johnson
LLY=Lilly (Eli)|NOVO-B.CO=Novo Nordisk
AMGN=Amgen|GILD=Gilead Sciences|REGN=Regeneron Pharmaceuticals|VRTX=Vertex Pharmaceuticals|BIIB=Biogen
4502.T=Takeda Pharmaceutical|4503.T=Astellas Pharma|4568.T=Daiichi Sankyo|4578.T=Otsuka Holdings|4507.T=Shionogi
IPN.PA=Ipsen|UCB.BR=UCB|ORNBV.HE=Orion|SOBI.ST=Swedish Orphan Biovitrum
VIRP.PA=Virbac|VETO.PA=Vetoquinol|ZTS=Zoetis
EMEIS.PA=emeis|CLARI.PA=Clariane|LNA.PA=LNA Santé
ERF.PA=Eurofins Scientific|LH=Labcorp|DGX=Quest Diagnostics
DIM.PA=Sartorius Stedim Biotech|SRT3.DE=Sartorius|DHR=Danaher Corporation|TMO=Thermo Fisher Scientific
WAT=Waters Corporation|A=Agilent Technologies|MTD=Mettler Toledo|RVTY=Revvity
SOON.SW=Sonova Holding|DEMANT.CO=Demant
STMN.SW=Straumann Holding|ALGN=Align Technology
SHL.DE=Siemens Healthineers|GEHC=GE HealthCare|PHIA.AS=Koninklijke Philips
SYK=Stryker Corporation|ZBH=Zimmer Biomet|SN.L=Smith & Nephew
MDT=Medtronic|ABT=Abbott Laboratories|BSX=Boston Scientific|EW=Edwards Lifesciences
UNH=UnitedHealth Group|ELV=Elevance Health|CI=Cigna|HUM=Humana|CNC=Centene Corporation
MCK=McKesson|COR=Cencora|CAH=Cardinal Health
FME.DE=Fresenius Medical Care|DVA=DaVita
DXCM=Dexcom|PODD=Insulet Corporation
HCA=HCA Healthcare|UHS=Universal Health Services
LONN.SW=Lonza Group|207940.KS=Samsung Biologics|2269.HK=WuXi Biologics (Cayman)|2359.HK=WuXi AppTec
CAP.PA=Capgemini|ACN=Accenture|CTSH=Cognizant|INFY.NS=Infosys|SOP.PA=Sopra Steria Group|TCS.NS=Tata Consultancy Services|HCLTECH.NS=HCL Technologies
ATE.PA=Alten|AUB.PA=Aubay|NRO.PA=Neurones|INF.PA=Infotel|WAVE.PA=Wavestone
DSY.PA=Dassault Systèmes|ADSK=Autodesk|PTC=PTC Inc.|CDNS=Cadence Design Systems|SNPS=Synopsys
STMPA.PA=STMicroelectronics|IFX.DE=Infineon Technologies|TXN=Texas Instruments|NXPI=NXP Semiconductors|ON=ON Semiconductor|ADI=Analog Devices|MCHP=Microchip Technology|6723.T=Renesas Electronics
NVDA=Nvidia|AMD=Advanced Micro Devices|AVGO=Broadcom|INTC=Intel|QCOM=Qualcomm|MRVL=Marvell Technology
2330.TW=Taiwan Semiconductor Manufacturing|2303.TW=United Microelectronics
MU=Micron Technology|000660.KS=SK hynix|005930.KS=Samsung Electronics|2408.TW=Nanya Technology
ASML.AS=ASML Holding|AMAT=Applied Materials|LRCX=Lam Research|KLAC=KLA Corporation|8035.T=Tokyo Electron|ASM.AS=ASM International
MSFT=Microsoft|ORCL=Oracle Corporation|SAP.DE=SAP|CRM=Salesforce|ADBE=Adobe Inc.|NOW=ServiceNow
INTU=Intuit|WDAY=Workday, Inc.|SGE.L=The Sage Group
CRWD=CrowdStrike|PANW=Palo Alto Networks|FTNT=Fortinet|ALLIX.PA=WALLIX GROUP
DELL=Dell Technologies|HPQ=HP Inc.|0992.HK=Lenovo Group|HPE=Hewlett Packard Enterprise|SMCI=Supermicro
AAPL=Apple Inc.|1810.HK=Xiaomi
CSCO=Cisco|ANET=Arista Networks|NOKIA.HE=Nokia|ERIC-B.ST=Telefonaktiebolaget LM Ericsson
STX=Seagate Technology|WDC=Western Digital|NTAP=NetApp
APH=Amphenol|TEL=TE Connectivity
WLN.PA=Worldline|ADYEN.AS=Adyen|FISV=Fiserv|GPN=Global Payments
BNP.PA=BNP Paribas|GLE.PA=Société Générale|ACA.PA=Crédit Agricole|SAN.MC=Banco Santander|INGA.AS=ING Groep
UCG.MI=UniCredit|ISP.MI=Intesa Sanpaolo|BBVA.MC=Banco Bilbao Vizcaya Argentaria|CABK.MC=CaixaBank|SAB.MC=Banco de Sabadell|BAMI.MI=Banco BPM
HSBA.L=HSBC Holdings|BARC.L=Barclays|LLOY.L=Lloyds Banking Group|NWG.L=NatWest Group|STAN.L=Standard Chartered
DBK.DE=Deutsche Bank|CBK.DE=Commerzbank|UBSG.SW=UBS Group
NDA-FI.HE=Nordea Bank Abp|SEB-A.ST=Skandinaviska Enskilda Banken|SWED-A.ST=Swedbank|SHB-A.ST=Svenska Handelsbanken|DNB.OL=DNB Bank|DANSKE.CO=Danske Bank
JPM=JPMorgan Chase|BAC=Bank of America|WFC=Wells Fargo|C=Citigroup|GS=Goldman Sachs|MS=Morgan Stanley
USB=U.S. Bancorp|PNC=PNC Financial Services|TFC=Truist Financial|FITB=Fifth Third Bancorp|HBAN=Huntington Bancshares|RF=Regions Financial Corporation|KEY=KeyCorp|CFG=Citizens Financial Group|MTB=M&T Bank
CS.PA=AXA|ALV.DE=Allianz|ZURN.SW=Zurich Insurance Group|G.MI=Assicurazioni Generali|AV.L=Aviva
SCR.PA=SCOR|MUV2.DE=Münchener Rückversicherungs-Gesellschaft Aktiengesellschaft in München|SREN.SW=Swiss Re|HNR1.DE=Hannover Rück
PGR=Progressive Corporation|TRV=Travelers Companies (The)|ALL=Allstate|CB=Chubb Limited|HIG=Hartford (The)
MRSH=Marsh McLennan|AON=Aon plc|AJG=Arthur J. Gallagher & Co.|WTW=Willis Towers Watson|BRO=Brown & Brown
ENX.PA=Euronext|DB1.DE=Deutsche Börse|LSEG.L=London Stock Exchange Group|ICE=Intercontinental Exchange|CME=CME Group|NDAQ=Nasdaq, Inc.|CBOE=Cboe Global Markets
V=Visa Inc.|MA=Mastercard|AXP=American Express|PYPL=PayPal
AMUN.PA=Amundi|BLK=BlackRock|TROW=T. Rowe Price|BEN=Franklin Resources|IVZ=Invesco
BX=Blackstone Inc.|KKR=KKR & Co.|APO=Apollo Global Management|ARES=Ares Management|EQT.ST=EQT|TKO.PA=Tikehau Capital|ANTIN.PA=Antin Infrastructure Partners
SPGI=S&P Global|MCO=Moody's Corporation|MSCI=MSCI|FDS=FactSet
SCHW=Charles Schwab Corporation|IBKR=Interactive Brokers|HOOD=Robinhood Markets
RY.TO=Royal Bank of Canada|BMO.TO=Bank of Montreal|BNS.TO=The Bank of Nova Scotia|CM.TO=Canadian Imperial Bank of Commerce|NA.TO=National Bank of Canada
CBA.AX=Commonwealth Bank of Australia|NAB.AX=National Australia Bank|WBC.AX=Westpac Banking|ANZ.AX=ANZ Group Holdings
8306.T=Mitsubishi UFJ Financial Group|8316.T=Sumitomo Mitsui Financial Group|8411.T=Mizuho Financial Group|8308.T=Resona Holdings
1398.HK=Industrial and Commercial Bank of China|0939.HK=China Construction Bank|3988.HK=Bank of China|1288.HK=Agricultural Bank of China|3968.HK=China Merchants Bank
AI.PA=L'Air Liquide|LIN=Linde plc|APD=Air Products
AKE.PA=Arkema|BAS.DE=BASF|EVK.DE=Evonik Industries|DOW=Dow Inc.|LYB=LyondellBasell
VCT.PA=Vicat|HOLN.SW=Holcim|HEI.DE=Heidelberg Materials|CRH=CRH plc|BZU.MI=Buzzi
RIO.L=Rio Tinto Group|BHP.AX=BHP Group|VALE3.SA=Vale|AAL.L=Anglo American|GLEN.L=Glencore|FMG.AX=Fortescue
FCX=Freeport-McMoRan|ANTO.L=Antofagasta|FM.TO=First Quantum Minerals|LUN.TO=Lundin Mining
NEM=Newmont|ABX.TO=Barrick Mining|K.TO=Kinross Gold|NST.AX=Northern Star Resources|GFI.JO=Gold Fields
MT.AS=ArcelorMittal|NUE=Nucor|STLD=Steel Dynamics|5401.T=Nippon Steel|005490.KS=POSCO Holdings
GIVN.SW=Givaudan|SY1.DE=Symrise|IFF=International Flavors & Fragrances
SHW=Sherwin-Williams|PPG=PPG Industries|AKZA.AS=Akzo Nobel
VRLA.PA=Verallia|BALL=Ball Corporation|AMCR=Amcor
SW=Smurfit Westrock|IP=International Paper|PKG=Packaging Corporation of America
VMC=Vulcan Materials Company|MLM=Martin Marietta Materials
CF=CF Industries|YAR.OL=Yara International|NTR.TO=Nutrien
UPM.HE=UPM-Kymmene|STERV.HE=Stora Enso|SCA-B.ST=Svenska Cellulosa Aktiebolaget SCA
MC.PA=LVMH Moët Hennessy - Louis Vuitton|RMS.PA=Hermès International|CFR.SW=Compagnie Financière Richemont|KER.PA=Kering|MONC.MI=Moncler
RNO.PA=Renault|STLAP.PA=Stellantis|VOW3.DE=Volkswagen|BMW.DE=Bayerische Motoren Werke|MBG.DE=Mercedes-Benz Group
F=Ford Motor Company|GM=General Motors|TSLA=Tesla, Inc.
7203.T=Toyota Motor|7267.T=Honda Motor|005380.KS=Hyundai Motor|000270.KS=Kia|7269.T=Suzuki Motor
1211.HK=BYD|0175.HK=Geely Automobile Holdings|2015.HK=Li Auto
ML.PA=Michelin|5108.T=Bridgestone|CON.DE=Continental
FR.PA=Valeo|FRVIA.PA=Forvia|OPM.PA=OPmobility|6902.T=DENSO|MG.TO=Magna International|APTV=Aptiv
AC.PA=Accor|MAR=Marriott International|HLT=Hilton Worldwide|IHG.L=InterContinental Hotels Group
SW.PA=Sodexo|CPG.L=Compass Group|ELIOR.PA=Elior Group
ITX.MC=Industria de Diseño Textil|HM-B.ST=H & M Hennes & Mauritz|9983.T=Fast Retailing|NXT.L=NEXT|LPP.WA=LPP
ADS.DE=adidas|NKE=Nike, Inc.|7936.T=ASICS|2020.HK=ANTA Sports Products|LULU=Lululemon Athletica|DECK=Deckers Brands
MCD=McDonald's|YUM=Yum! Brands|CMG=Chipotle Mexican Grill|SBUX=Starbucks|DPZ=Domino's
CCL=Carnival Corporation|RCL=Royal Caribbean Group|NCLH=Norwegian Cruise Line Holdings
BKNG=Booking Holdings|ABNB=Airbnb|EXPE=Expedia Group|9961.HK=Trip.com Group
AMZN=Amazon|9988.HK=Alibaba Group Holding|EBAY=eBay Inc.|9618.HK=JD.com
DASH=DoorDash|DHER.DE=Delivery Hero|3690.HK=Meituan
HD=Home Depot (The)|LOW=Lowe's|KGF.L=Kingfisher
TJX=TJX Companies|ROST=Ross Stores
AZO=AutoZone|ORLY=O'Reilly Automotive|GPC=Genuine Parts Company
DHI=D. R. Horton|LEN=Lennar|PHM=PulteGroup|NVR=NVR, Inc.
LVS=Las Vegas Sands|WYNN=Wynn Resorts|MGM=MGM Resorts|0027.HK=Galaxy Entertainment Group
FDJU.PA=FDJ United|ALWN.AT=Allwyn|EVO.ST=Evolution
SK.PA=SEB|SN=SharkNinja|6690.HK=Haier Smart Home
OR.PA=L'Oréal|EL=Estée Lauder Companies (The)|ITP.PA=Interparfums
PG=Procter & Gamble|ULVR.L=Unilever|CL=Colgate-Palmolive|RKT.L=Reckitt Benckiser Group|KMB=Kimberly-Clark|CHD=Church & Dwight|CLX=Clorox
BN.PA=Danone|NESN.SW=Nestlé|MDLZ=Mondelez International|KHC=Kraft Heinz|GIS=General Mills|HSY=Hershey Company (The)
KO=Coca-Cola Company (The)|PEP=PepsiCo|KDP=Keurig Dr Pepper|MNST=Monster Beverage|CCEP.AS=Coca-Cola Europacific Partners
RI.PA=Pernod Ricard|DGE.L=Diageo|RCO.PA=Rémy Cointreau|BF-B=Brown–Forman|STZ=Constellation Brands
ABI.BR=Anheuser-Busch InBev|HEIA.AS=Heineken
PM=Philip Morris International|MO=Altria|BATS.L=British American Tobacco p.l.c.|IMB.L=Imperial Brands
CA.PA=Carrefour|AD.AS=Koninklijke Ahold Delhaize|TSCO.L=Tesco|KR=Kroger
WMT=Walmart|COST=Costco|TGT=Target Corporation
DG=Dollar General|DLTR=Dollar Tree
ORA.PA=Orange|DTE.DE=Deutsche Telekom|TEF.MC=Telefónica|VOD.L=Vodafone Group Public|BT-A.L=BT Group|KPN.AS=Koninklijke KPN
T=AT&T|VZ=Verizon|TMUS=T-Mobile US
TFI.PA=TF1|MMT.PA=Métropole Télévision
PUB.PA=Publicis Groupe|OMC=Omnicom Group
GOOGL=Alphabet Inc. (Class A)|META=Meta Platforms|0700.HK=Tencent Holdings|9888.HK=Baidu
NFLX=Netflix|DIS=Walt Disney Company (The)
UBI.PA=Ubisoft Entertainment|TTWO=Take-Two Interactive|CDR.WA=CD Projekt Red|7974.T=Nintendo|9999.HK=NetEase
9432.T=NTT|9433.T=KDDI|9434.T=SoftBank Corp.
ENGI.PA=Engie|IBE.MC=Iberdrola|ENEL.MI=Enel SpA|EOAN.DE=E.ON|RWE.DE=RWE
DUK=Duke Energy|SO=Southern Company|NEE=NextEra Energy|AEP=American Electric Power|D=Dominion Energy
CEG=Constellation Energy|VST=Vistra Corp.|NRG=NRG Energy
NG.L=National Grid|TRN.MI=Terna|RED.MC=Redeia Corporación|ELI.BR=Elia Group
SVT.L=Severn Trent|UU.L=United Utilities Group
SRG.MI=Snam|IG.MI=Italgas
TTE.PA=TotalEnergies|SHEL.L=Shell|BP.L=BP p.l.c.|ENI.MI=Eni|EQNR.OL=Equinor
CVX=Chevron Corporation|COP=ConocoPhillips|OXY=Occidental Petroleum
SLB=Schlumberger|HAL=Halliburton|BKR=Baker Hughes
LI.PA=Klépierre|SPG=Simon Property Group|CARM.PA=Carmila|MERY.PA=Mercialys
GFC.PA=Gecina|COV.PA=Covivio|ICAD.PA=Icade
ARG.PA=Argan|PLD=Prologis|SGRO.L=SEGRO
AMT=American Tower|CCI=Crown Castle|SBAC=SBA Communications|CLNX.MC=Cellnex Telecom
EQIX=Equinix|DLR=Digital Realty
MPC=Marathon Petroleum|VLO=Valero Energy|PSX=Phillips 66
CNQ.TO=Canadian Natural Resources|SU.TO=Suncor Energy|CVE.TO=Cenovus Energy|IMO.TO=Imperial Oil
WMB=Williams Companies|KMI=Kinder Morgan|OKE=Oneok|ENB.TO=Enbridge|TRP.TO=TC Energy
PSA=Public Storage|EXR=Extra Space Storage
ESS=Essex Property Trust|UDR=UDR, Inc.|MAA=Mid-America Apartment Communities|CPT=Camden Property Trust|INVH=Invitation Homes
KIM=Kimco Realty|REG=Regency Centers|FRT=Federal Realty Investment Trust
`;

const MAX = 4;
let byTitle: Map<string, { ticker: string; name: string }[]> | null = null;

/** The first four others of its trade, none when the title is not in the list. */
export function tradeOf(symbol: string): { ticker: string; name: string }[] {
  byTitle ??= new Map(TRADES.trim().split('\n').flatMap((line) => {
    const all = line.split('|').map((x) => { const at = x.indexOf('='); return { ticker: x.slice(0, at), name: x.slice(at + 1) }; });
    return all.map((c) => [c.ticker, all] as const);
  }));
  const s = symbol.toUpperCase();
  return (byTitle.get(s) ?? []).filter((c) => c.ticker !== s).slice(0, MAX);
}
