import { OPEN_STAGES, WON_STAGES } from './constants';
import { riyadhISODate } from './format';
import type { Award, Opportunity } from './types';

/** Best available deal value: the latest quotation if submitted, otherwise the estimate. */
export const oppValue = (o: Pick<Opportunity, 'quotation_value' | 'estimated_value'>) => Number(o.quotation_value ?? o.estimated_value ?? 0);
export const weighted = (o: Opportunity) => (oppValue(o) * (o.probability ?? 0)) / 100;
export const isOpen = (o: Opportunity) => OPEN_STAGES.includes(o.stage);
export const isWon = (o: Opportunity) => WON_STAGES.includes(o.stage);
export const isLost = (o: Opportunity) => o.stage === 'lost';
export const grossProfit = (o: Opportunity) => (o.estimated_cost != null ? oppValue(o) - Number(o.estimated_cost) : null);

/** Date a deal closed (won or lost), as Riyadh YYYY-MM-DD */
export const closedOn = (o: Opportunity) => (o.won_at ? riyadhISODate(o.won_at) : o.lost_at ? riyadhISODate(o.lost_at) : null);

export interface Range { from: string; to: string }
export const inRange = (iso: string | null | undefined, r: Range | null) => !r || (!!iso && iso >= r.from && iso <= r.to);

export function periodRange(kind: string, todayIso: string): Range | null {
  const [y, m] = todayIso.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  switch (kind) {
    case 'month': return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${lastDay(y, m)}` };
    case 'quarter': { const q = Math.floor((m - 1) / 3); const sm = q * 3 + 1; return { from: `${y}-${pad(sm)}-01`, to: `${y}-${pad(sm + 2)}-${lastDay(y, sm + 2)}` }; }
    case 'year': return { from: `${y}-01-01`, to: `${y}-12-31` };
    case 'last_year': return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    default: return null;
  }
}

export function summarize(opps: Opportunity[], range: Range | null, awards: Award[] = []) {
  const created = opps.filter((o) => inRange(riyadhISODate(o.created_at), range));
  const open = opps.filter(isOpen);
  const won = opps.filter((o) => isWon(o) && inRange(closedOn(o), range));
  const lost = opps.filter((o) => isLost(o) && inRange(closedOn(o), range));
  const awardByOpp = Object.fromEntries(awards.map((a) => [a.opportunity_id, a]));
  const wonValue = won.reduce((s, o) => s + Number(awardByOpp[o.id]?.contract_value ?? oppValue(o)), 0);
  const wonGP = won.reduce((s, o) => { const a = awardByOpp[o.id]; const cost = a?.estimated_cost ?? o.estimated_cost; return cost != null ? s + Number(a?.contract_value ?? oppValue(o)) - Number(cost) : s; }, 0);
  const pipelineValue = open.reduce((s, o) => s + oppValue(o), 0);
  const weightedValue = open.reduce((s, o) => s + weighted(o), 0);
  const pipelineGP = open.reduce((s, o) => s + (grossProfit(o) ?? 0) * (o.probability / 100), 0);
  const closed = won.length + lost.length;
  return {
    leads: created.length, open: open.length, pipelineValue, weightedValue, pipelineGP,
    won: won.length, wonValue, wonGP, lost: lost.length, lostValue: lost.reduce((s, o) => s + oppValue(o), 0),
    conversion: closed ? (won.length / closed) * 100 : 0,
    avgDeal: won.length ? wonValue / won.length : 0,
    wonList: won, lostList: lost, openList: open, createdList: created,
  };
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
