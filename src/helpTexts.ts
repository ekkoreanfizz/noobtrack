/** Precise definitions shown in the « ? » bubbles of the sheets (no advice: what the figure is and how it is read). */
export const HELP = {
  range52: 'Plus haut et plus bas cours de clôture des 52 dernières semaines. Le trait noir montre où se situe le cours d’aujourd’hui entre les deux.',
  record: 'Écart entre le dernier cours et le plus haut cours de clôture de tout l’historique lu (jusqu’à 10 ans). Après une baisse de 50 %, il faut +100 % pour revenir au record.',
  risk: 'Volatilité sur 1 an : l’ampleur moyenne des mouvements quotidiens, ramenée à l’année. Moins de 20 % = calme, de 20 à 35 % = agitée, plus de 35 % = très agitée. La pire baisse est la plus forte chute d’un plus haut à un plus bas sur 1 an.',
  sinceBuy: 'Ta ligne comparée au même argent placé aux mêmes dates dans un ETF MSCI World (Amundi, CW8), au cours de clôture de chaque jour d’achat ou de vente.',
  perf: 'Variation du cours de clôture sur 1 an (252 séances) et sur 5 ans (1 260 séances), hors dividendes.',
  rsi: 'RSI (Relative Strength Index) : de 0 à 100, il compare l’ampleur des hausses et des baisses des dernières séances. Peu de jours : il réagit vite. Beaucoup de jours : il est plus calme. Ton choix vaut pour tous les titres ; les alertes de l’appli restent sur 10 jours. Sous 30 = survendu (le titre a beaucoup baissé en peu de temps), au-dessus de 70 = suracheté. Ce n’est pas un signal d’achat ou de vente à lui seul.',
  trends: 'Pour chaque durée, la moyenne mobile des 20, 50 ou 200 dernières séances (jours de bourse), soit environ 1 mois, 2 mois et demi et 10 mois. Haussière : le cours est au-dessus de sa moyenne et la moyenne monte. Baissière : le cours est en dessous et la moyenne baisse. Sinon : neutre.',
  glanceChart: 'Synthèse des tendances sur 1 mois, 2 mois et demi et 10 mois (20, 50 et 200 séances) et du signal le plus marquant du jour.',
  glanceCompany: 'Score de Piotroski (9 critères de rentabilité, de dette et d’efficacité, d’après les comptes officiels) et dette nette exprimée en années d’EBITDA (résultat d’exploitation + amortissements) : le temps qu’il faudrait pour la rembourser.',
  glancePrice: 'Le cours d’aujourd’hui face au prix auquel l’action s’échange d’habitude, sur 10 ans, d’après son bénéfice, sa trésorerie, son dividende et sa tendance. Une information, pas un signal : « chère » ne veut pas dire « à éviter », « bon marché » ne veut pas dire « à acheter ».',
  glanceScore: 'D’après la note de l’entreprise : bénéfice en vrai cash, dette, nombre d’actions et marge.',
  glanceDividend: 'Rendement : dividendes versés sur 12 mois ÷ cours. Régularité : nombre d’années sans baisse du dividende sur 10 ans.',
} as const;
