import type { CalendarEvent } from './types';

export type EventCategory = 'rates' | 'inflation' | 'jobs' | 'growth' | 'housing' | 'surveys' | 'consumer' | 'trade' | 'energy' | 'speeches' | 'bonds' | 'other';

export const CATEGORIES: { value: EventCategory; label: string }[] = [
  { value: 'rates', label: 'Central banks' },
  { value: 'inflation', label: 'Inflation' },
  { value: 'jobs', label: 'Employment' },
  { value: 'growth', label: 'Growth' },
  { value: 'consumer', label: 'Consumer' },
  { value: 'surveys', label: 'Business surveys' },
  { value: 'housing', label: 'Housing' },
  { value: 'trade', label: 'Trade & flows' },
  { value: 'energy', label: 'Energy' },
  { value: 'bonds', label: 'Bond auctions' },
  { value: 'speeches', label: 'Speeches' },
  { value: 'other', label: 'Other' },
];

/** FRED series that track an event, and how to turn levels into the released figure. */
export type FredLink = { series: string; calc: 'level' | 'pct' | 'diff'; label: string };

export type EventInfo = {
  category: EventCategory;
  about: string;
  measures: string;
  /** +1 when a higher figure is good for the currency, -1 when lower is good, 0 when not directional. */
  direction: 1 | -1 | 0;
  usualEffect: string;
  frequency?: string;
  source?: string;
  fred?: FredLink;
};

type Rule = { re: RegExp; countries?: string[]; info: Partial<EventInfo> & { category: EventCategory } };

const GOOD_HIGH = 'A reading above forecast usually supports the currency; below forecast tends to weigh on it.';
const GOOD_LOW = 'A reading below forecast usually supports the currency; above forecast tends to weigh on it.';

const RULES: Rule[] = [
  {
    re: /bank holiday|holiday/i,
    info: {
      category: 'other',
      about: 'Banks and most financial markets in this economy are closed for a public holiday.',
      measures: 'Market closure',
      direction: 0,
      usualEffect: 'Thinner liquidity: spreads can widen and moves can be erratic while local traders are away.',
    },
  },
  {
    re: /speaks|speech|testifies|testimony|press conference|hearing/i,
    info: {
      category: 'speeches',
      about: 'Public remarks by a policymaker or official. Comments about the outlook for rates, inflation or growth can shift expectations quickly.',
      measures: 'Tone and guidance on future monetary policy',
      direction: 0,
      usualEffect: 'More hawkish than expected (leaning toward higher rates) tends to support the currency; dovish remarks tend to weigh on it.',
    },
  },
  {
    re: /minutes|monetary policy (statement|report|summary)|rate statement|policy statement|economic projections|beige book/i,
    info: {
      category: 'rates',
      about: 'Detailed account of the central bank’s latest policy discussion, including how members weighed risks to growth and inflation.',
      measures: 'Policymakers’ views on the economy and the likely path of interest rates',
      direction: 0,
      usualEffect: 'Hawkish language tends to support the currency; dovish language tends to weigh on it.',
    },
  },
  {
    re: /federal funds rate|cash rate|official bank rate|main refinancing rate|deposit facility rate|overnight rate|policy rate|interest rate|libor rate|loan prime rate|rate decision|SNB Policy/i,
    info: {
      category: 'rates',
      about: 'The central bank’s benchmark interest-rate decision — the single most influential scheduled event for a currency.',
      measures: 'The rate at which the central bank lends to or pays commercial banks',
      direction: 1,
      usualEffect: 'A higher rate than expected tends to lift the currency. Markets also react strongly to the accompanying guidance.',
      frequency: 'Roughly every 6–8 weeks',
    },
  },
  {
    re: /core pce/i,
    countries: ['USD'],
    info: {
      category: 'inflation',
      about: 'The Federal Reserve’s preferred inflation gauge, excluding volatile food and energy prices.',
      measures: 'Change in the price of goods and services bought by consumers, excluding food and energy',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly, near month-end',
      source: 'Bureau of Economic Analysis',
      fred: { series: 'PCEPILFE', calc: 'pct', label: 'Core PCE price index, m/m %' },
    },
  },
  {
    re: /core cpi/i,
    info: {
      category: 'inflation',
      about: 'Consumer inflation excluding food and energy; watched closely because it shows the underlying trend central banks target.',
      measures: 'Change in the price of a basket of consumer goods and services, excluding food and energy',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /\bcpi\b|consumer price|inflation rate|hicp/i,
    info: {
      category: 'inflation',
      about: 'Headline consumer inflation, the main input for central bank interest-rate decisions.',
      measures: 'Change in the price of a representative basket of consumer goods and services',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /\bppi\b|producer price|import prices|export prices|wholesale price/i,
    info: {
      category: 'inflation',
      about: 'Prices charged by producers or paid for imports. Pipeline pressure here often passes through to consumer prices later.',
      measures: 'Change in prices at the producer or border level',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /inflation expectations/i,
    info: {
      category: 'inflation',
      about: 'Survey of the inflation rate households or businesses expect over the coming year.',
      measures: 'Expected inflation rate',
      direction: 1,
      usualEffect: GOOD_HIGH,
    },
  },
  {
    re: /unemployment claims|jobless claims|claimant count|unemployment rate|unemployment change/i,
    info: {
      category: 'jobs',
      about: 'Measures slack in the labour market. Rising unemployment points to a cooling economy and can push a central bank toward cutting rates.',
      measures: 'Share of the labour force out of work, or new filings for unemployment benefits',
      direction: -1,
      usualEffect: GOOD_LOW,
    },
  },
  {
    re: /non-farm|employment change|payrolls|jolts|job openings|average hourly earnings|wage|labor cost|labour cost|adp/i,
    info: {
      category: 'jobs',
      about: 'Tracks hiring and pay. Strong job and wage growth fuels spending and inflation pressure.',
      measures: 'Change in the number of employed people, job openings, or earnings',
      direction: 1,
      usualEffect: GOOD_HIGH,
    },
  },
  {
    re: /\bgdp\b|gross domestic/i,
    info: {
      category: 'growth',
      about: 'The broadest measure of economic activity and the primary gauge of the economy’s health.',
      measures: 'Change in the inflation-adjusted value of all goods and services produced',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Quarterly, with advance, preliminary and final estimates',
    },
  },
  {
    re: /retail sales|consumer spending|household spending|personal spending|personal income/i,
    info: {
      category: 'consumer',
      about: 'Consumer spending drives most of a developed economy’s output; this is a timely read on it.',
      measures: 'Change in the total value of sales at the retail level',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /consumer sentiment|consumer confidence|consumer climate|uom/i,
    info: {
      category: 'consumer',
      about: 'Survey of how households feel about current conditions and their outlook; confident consumers tend to spend more.',
      measures: 'Level of a composite index based on surveyed households',
      direction: 1,
      usualEffect: GOOD_HIGH,
    },
  },
  {
    re: /industrial production|manufacturing production|capacity utilization|factory orders|durable goods|business inventories|machinery orders|industrial output/i,
    info: {
      category: 'growth',
      about: 'Output and orders in the industrial sector, a cyclical part of the economy that turns early.',
      measures: 'Change in production volume, orders, or the share of capacity in use',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /pmi|manufacturing index|services index|empire state|philly fed|richmond|business confidence|business climate|ifo|zew|tankan|sentiment index|nahb/i,
    info: {
      category: 'surveys',
      about: 'Survey of purchasing managers or executives. Readings above 50 (or above zero for balance indices) signal expansion.',
      measures: 'Diffusion index built from questions on output, orders, hiring, prices and outlook',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /leading index|economic index|cb leading/i,
    info: {
      category: 'growth',
      about: 'Composite of forward-looking indicators designed to anticipate turning points in the business cycle.',
      measures: 'Change in a composite index of leading indicators',
      direction: 1,
      usualEffect: GOOD_HIGH,
    },
  },
  {
    re: /housing starts|building permits|home sales|house price|hpi|mortgage|construction|building approvals|housing/i,
    info: {
      category: 'housing',
      about: 'Activity in the housing market, which is sensitive to interest rates and drives related spending.',
      measures: 'Number of new homes started, permits issued, homes sold, or change in prices',
      direction: 1,
      usualEffect: GOOD_HIGH,
      frequency: 'Monthly',
    },
  },
  {
    re: /trade balance|current account|tic |capital flows|foreign investment|exports|imports/i,
    info: {
      category: 'trade',
      about: 'Flows of goods, services and capital with the rest of the world, which shape demand for the currency.',
      measures: 'Difference between the value of exports and imports, or net foreign investment',
      direction: 1,
      usualEffect: GOOD_HIGH,
    },
  },
  {
    re: /crude oil|natural gas|api weekly|oil inventories|gasoline|eia/i,
    info: {
      category: 'energy',
      about: 'Weekly change in energy stockpiles, a direct read on supply and demand for oil or gas.',
      measures: 'Change in the number of barrels (or cubic feet) held in inventory',
      direction: -1,
      usualEffect: 'A larger build than expected tends to weigh on energy prices; a draw tends to lift them. Mostly affects oil and gas rather than the currency.',
      frequency: 'Weekly',
      source: 'Energy Information Administration / industry reports',
    },
  },
  {
    re: /auction|bond|bill|note|gilt|bund|jgb/i,
    info: {
      category: 'bonds',
      about: 'Government debt sale. Demand and the yield achieved show how investors view the economy and inflation.',
      measures: 'Average yield and bid-to-cover ratio of the auction',
      direction: 1,
      usualEffect: 'Higher yields than the previous sale tend to support the currency.',
    },
  },
  {
    re: /budget|fiscal|government|election|summit|opec|g7|g20|eurogroup|ecofin/i,
    info: {
      category: 'other',
      about: 'Political or fiscal event that can change the outlook for government spending, regulation or commodities.',
      measures: 'Outcome and communication of the meeting or vote',
      direction: 0,
      usualEffect: 'Impact depends on whether the outcome surprises markets.',
    },
  },
];

const US_SOURCES: [RegExp, string][] = [
  [/cpi|ppi|non-farm|unemployment rate|hourly earnings|import prices|jolts|employment cost/i, 'Bureau of Labor Statistics'],
  [/claims/i, 'Department of Labor'],
  [/retail sales|housing starts|building permits|durable goods|business inventories|new home sales|factory orders|trade balance/i, 'Census Bureau'],
  [/gdp|pce|personal (income|spending)|current account/i, 'Bureau of Economic Analysis'],
  [/industrial production|capacity utilization|federal funds|fomc|beige book/i, 'Federal Reserve'],
  [/uom|michigan/i, 'University of Michigan'],
  [/ism/i, 'Institute for Supply Management'],
  [/flash .*pmi|s&p/i, 'S&P Global'],
  [/empire state/i, 'Federal Reserve Bank of New York'],
  [/philly fed/i, 'Federal Reserve Bank of Philadelphia'],
  [/nahb/i, 'National Association of Home Builders'],
  [/pending home|existing home/i, 'National Association of Realtors'],
  [/cb |conference board/i, 'The Conference Board'],
  [/adp/i, 'ADP Research'],
  [/tic /i, 'Department of the Treasury'],
];

const COUNTRY_SOURCE: Record<string, string> = {
  USD: 'U.S. statistical agencies / Federal Reserve',
  EUR: 'Eurostat / European Central Bank / national statistics offices',
  GBP: 'Office for National Statistics / Bank of England',
  JPY: 'Statistics Bureau of Japan / Bank of Japan / METI',
  AUD: 'Australian Bureau of Statistics / Reserve Bank of Australia',
  CAD: 'Statistics Canada / Bank of Canada',
  CHF: 'Federal Statistical Office / Swiss National Bank / SECO',
  NZD: 'Stats NZ / Reserve Bank of New Zealand',
  CNY: 'National Bureau of Statistics / People’s Bank of China',
};

/** Exact-title FRED links for US releases (mirrors the server's actual-fill rules). */
const US_FRED: Record<string, FredLink> = {
  'Unemployment Rate': { series: 'UNRATE', calc: 'level', label: 'Unemployment rate, %' },
  'Unemployment Claims': { series: 'ICSA', calc: 'level', label: 'Initial jobless claims' },
  'Non-Farm Employment Change': { series: 'PAYEMS', calc: 'diff', label: 'Payroll change, thousands' },
  'CPI m/m': { series: 'CPIAUCSL', calc: 'pct', label: 'CPI, m/m %' },
  'Core CPI m/m': { series: 'CPILFESL', calc: 'pct', label: 'Core CPI, m/m %' },
  'PPI m/m': { series: 'PPIFIS', calc: 'pct', label: 'PPI final demand, m/m %' },
  'Retail Sales m/m': { series: 'RSAFS', calc: 'pct', label: 'Retail sales, m/m %' },
  'Core Retail Sales m/m': { series: 'RSFSXMV', calc: 'pct', label: 'Retail sales ex autos, m/m %' },
  'Industrial Production m/m': { series: 'INDPRO', calc: 'pct', label: 'Industrial production, m/m %' },
  'Capacity Utilization Rate': { series: 'TCU', calc: 'level', label: 'Capacity utilization, %' },
  'Core PCE Price Index m/m': { series: 'PCEPILFE', calc: 'pct', label: 'Core PCE, m/m %' },
  'Housing Starts': { series: 'HOUST', calc: 'level', label: 'Housing starts, thousands' },
  'Building Permits': { series: 'PERMIT', calc: 'level', label: 'Building permits, thousands' },
  'Federal Funds Rate': { series: 'DFEDTARU', calc: 'level', label: 'Fed funds target (upper), %' },
};

const FALLBACK: EventInfo = {
  category: 'other',
  about: 'Scheduled economic release or event for this currency.',
  measures: 'See the publishing agency for methodology',
  direction: 1,
  usualEffect: GOOD_HIGH,
};

export function eventInfo(e: Pick<CalendarEvent, 'title' | 'country' | 'impact'>): EventInfo {
  const rule = e.impact === 'holiday' ? RULES[0] : RULES.find((r) => r.re.test(e.title) && (!r.countries || r.countries.includes(e.country)));
  const info: EventInfo = { ...FALLBACK, ...rule?.info };
  if (e.country === 'USD') {
    info.source ??= US_SOURCES.find(([re]) => re.test(e.title))?.[1];
    info.fred ??= US_FRED[e.title];
  }
  info.source ??= COUNTRY_SOURCE[e.country];
  return info;
}

const PAIRS: Record<string, { symbol: string; label: string }> = {
  USD: { symbol: 'DX-Y.NYB', label: 'US Dollar Index' },
  EUR: { symbol: 'EURUSD=X', label: 'EUR/USD' },
  GBP: { symbol: 'GBPUSD=X', label: 'GBP/USD' },
  JPY: { symbol: 'USDJPY=X', label: 'USD/JPY' },
  AUD: { symbol: 'AUDUSD=X', label: 'AUD/USD' },
  CAD: { symbol: 'USDCAD=X', label: 'USD/CAD' },
  CHF: { symbol: 'USDCHF=X', label: 'USD/CHF' },
  NZD: { symbol: 'NZDUSD=X', label: 'NZD/USD' },
  CNY: { symbol: 'USDCNY=X', label: 'USD/CNY' },
};

/** Baahzaar symbols worth opening next to an event, most relevant first. */
export function relatedSymbols(e: Pick<CalendarEvent, 'title' | 'country' | 'impact'>): { symbol: string; label: string }[] {
  const out: { symbol: string; label: string }[] = [];
  const info = eventInfo(e);
  const add = (symbol: string, label: string) => !out.some((o) => o.symbol === symbol) && out.push({ symbol, label });
  if (e.country === 'USD') {
    if (info.category === 'rates' || /fomc|fed/i.test(e.title)) {
      add('FRED:DFF', 'Effective Fed funds rate');
      add('FRED:DGS10', '10Y Treasury yield');
    }
    if (info.category === 'bonds') add('FRED:DGS10', '10Y Treasury yield');
    if (info.category === 'housing') {
      add('FRED:HOUST', 'Housing starts');
      add('FRED:MORTGAGE30US', '30Y mortgage rate');
    }
    if (info.category === 'inflation') add('FRED:CPIAUCSL', 'CPI index');
    if (info.category === 'jobs') add('FRED:UNRATE', 'Unemployment rate');
    if (info.fred) add(`FRED:${info.fred.series}`, info.fred.label);
  }
  if (/crude|oil|opec|api weekly/i.test(e.title)) add('CL=F', 'WTI crude oil');
  if (/natural gas/i.test(e.title)) add('NG=F', 'Natural gas');
  const pair = PAIRS[e.country];
  if (pair) add(pair.symbol, pair.label);
  if (e.country === 'USD' || e.country === 'ALL') add('^GSPC', 'S&P 500');
  return out.slice(0, 4);
}

const UNIT: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 };

/** Parses calendar figures such as "0.3%", "-43B", "1.31M", "<0.10%". */
export function parseFigure(s: string | undefined): number | null {
  const m = /(-?\d+(?:[.,]\d+)?)\s*([KMBT])?/i.exec((s ?? '').replace(/,(?=\d{3})/g, ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) ? n * (UNIT[(m[2] ?? '').toUpperCase()] ?? 1) : null;
}

/** 'better' / 'worse' for the currency when the actual is compared with the forecast (or previous). */
export function surprise(e: CalendarEvent, direction: number): 'better' | 'worse' | null {
  if (!direction) return null;
  const actual = parseFigure(e.actual);
  const ref = parseFigure(e.forecast) ?? parseFigure(e.previous);
  if (actual === null || ref === null || actual === ref) return null;
  return (actual > ref) === direction > 0 ? 'better' : 'worse';
}
