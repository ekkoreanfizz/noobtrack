import type { Plugin, Connect } from 'vite';
import { handleBanks } from './banks';
import { handleBankModel } from './bankModel';
import { handleStockQuotes } from './stockQuotes';
import { handleBenchmarkHistory } from './benchmarkHistory';
import { handleRates } from './rates';
import { handleSearch } from './search';
import { handleFx } from './fx';
import { handleDividends } from './dividends';
import { handleJustEtf } from './justetf';
import { handleIndex } from './indexFunds';
import { handleIndexCompanies } from './indexCompanies';
import { handleMarket, handleNews } from './market';
import { handleCommodities } from './commodities';
import { handlePriceHistory } from './priceHistory';
import { handleFeed } from './feeds';
import { handleChannel, handleThumb } from './channels';
import { handleSummaries } from './summaries';
import { handlePeers } from './peers';
import { handleCompare } from './compare';
import { handleIndustries } from './industries';
import { handleCompany } from './company';
import { handleValuation } from './valuation';
import { handleBalance } from './balance';
import { handleIsin } from './isin';
import { handleSectorValues } from './sectorValues';
import { handleSectorBreadth } from './sectorBreadth';
import { handleAgenda } from './agenda';
import { handleCrises } from './crises';
import { handleDayNews, handleScores, handleScpi } from './scores';

/**
 * Local API served by Vite itself (dev and preview), replacing the former
 * Supabase edge functions. Market data is fetched server-side from Yahoo
 * Finance, which avoids the browser's CORS restrictions.
 *
 *   POST /api/banques            { action, pass, … }  (lecture des comptes, Enable Banking)
 *   POST /api/modele-banque      { bank, model }  (mise en page masquée d’un relevé non lu, formulaire Google d’Aubin)
 *   POST /api/stock-quotes       { tickers?, isins?, isinTickers? }
 *   POST /api/benchmark-history  { range?, presets?, tickers? }
 *   POST /api/rates              { file? }  (taux officiels depuis GitHub)
 *   POST /api/fx                 taux de change de référence de la BCE
 *   POST /api/dividends          { tickers, from }  (dividendes versés, Yahoo)
 *   POST /api/justetf            { isin }  (pays et secteurs d’un ETF, page justETF)
 *   POST /api/indice             { id }  (pays et secteurs d’un grand indice, fonds SPDR de State Street)
 *   POST /api/indice-activites   { id }  (sous-secteurs d’un grand indice, listes d’entreprises de State Street)
 *   POST /api/marche             indices du jour (récap)
 *   POST /api/matieres           matières premières et taux du jour (Yahoo)
 *   POST /api/actus              { items: [{ key, symbol }] }  (titres d’actualité, Yahoo)
 *   POST /api/historique         { tickers, range? }  (cours quotidiens avec volume, Cours et risque)
 *   POST /api/chaine           { url }  (nom d’une chaîne YouTube ou d’un Substack à suivre)
 *   POST /api/vignette         { id }   (image d’une vidéo YouTube)
 *   POST /api/concurrents        { symbol }  (concurrents suggérés, Yahoo)
 *   POST /api/comparer          { symbols } (PER, ventes, marge et dette de quelques entreprises, Yahoo)
 *   POST /api/activites         { tickers }  (activité de chaque action : sous-secteurs, Yahoo)
 *   POST /api/valorisation       { symbol, isin? } (10 ans de chiffres par action : Yahoo, SEC, rapports européens, CompaniesMarketCap)
 *   POST /api/entreprise         { isin }    (comptes annuels officiels : GLEIF + filings.xbrl.org)
 *   POST /api/bilan              { symbol, isin? } (dernier bilan publié, France et États-Unis : SEC, Yahoo, registre info-financiere.gouv.fr)
 *   POST /api/isin               { symbols } (code ISIN d’un ticker : registre ESMA, confirmé par Yahoo)
 *   POST /api/secteurs-valeur    { zone }    (PER et prix / valeur comptable des fonds sectoriels, State Street)
 *   POST /api/secteurs-largeur   { from, last } (actions du S&P 500 en hausse, en tout et par secteur : State Street, Yahoo)
 *   POST /api/agenda             { tickers } (dates de résultats, Yahoo ; taux et économie : agenda.json sur GitHub)
 *   POST /api/crises             { symbols } (baisse pendant les crises de 2008, 2020 et 2022, Yahoo)
 *   POST /api/scpi               prix de retrait des SCPI (scpi.json sur GitHub, relu chaque semaine)
 *   POST /api/scores             notes des grandes entreprises (scores.json sur GitHub, refait chaque soir)
 *   POST /api/actualite          actualité du jour et tendance des indices (actualite.json sur GitHub)
 */
export const ROUTES: Record<string, (body: unknown) => Promise<{ status: number; json: unknown }>> = {
  '/api/banques': handleBanks,
  '/api/modele-banque': handleBankModel,
  '/api/stock-quotes': handleStockQuotes,
  '/api/benchmark-history': handleBenchmarkHistory,
  '/api/rates': handleRates,
  '/api/search': handleSearch,
  '/api/fx': handleFx,
  '/api/dividends': handleDividends,
  '/api/justetf': handleJustEtf,
  '/api/indice': handleIndex,
  '/api/indice-activites': handleIndexCompanies,
  '/api/marche': handleMarket,
  '/api/matieres': handleCommodities,
  '/api/actus': handleNews,
  '/api/historique': handlePriceHistory,
  '/api/flux': handleFeed,
  '/api/chaine': handleChannel,
  '/api/vignette': handleThumb,
  '/api/resumes': handleSummaries,
  '/api/concurrents': handlePeers,
  '/api/comparer': handleCompare,
  '/api/activites': handleIndustries,
  '/api/entreprise': handleCompany,
  '/api/valorisation': handleValuation,
  '/api/bilan': handleBalance,
  '/api/isin': handleIsin,
  '/api/secteurs-valeur': handleSectorValues,
  '/api/secteurs-largeur': handleSectorBreadth,
  '/api/agenda': handleAgenda,
  '/api/crises': handleCrises,
  '/api/scores': handleScores,
  '/api/scpi': handleScpi,
  '/api/actualite': handleDayNews,
};

const MAX_BODY = 64 * 1024;

function readJson(req: Connect.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

const middleware: Connect.NextHandleFunction = (req, res, next) => {
  const path = (req.url ?? '').split('?')[0];
  const handler = ROUTES[path];
  if (!handler) return next();
  const send = (status: number, json: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(json));
  };
  if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
  readJson(req)
    .then((body) => handler(body))
    .then(({ status, json }) => send(status, json))
    .catch((e: unknown) => send(400, { error: e instanceof Error ? e.message : 'bad request' }));
};

export function localApi(): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
