// ── Polymarket, read live from the page ──
// The feed snapshot keeps each Polymarket question's price as it stood when the snapshot was
// built; this reads the price now. Polymarket's public Gamma API needs no account and answers any
// site (access-control-allow-origin: *), so the page calls it itself. Every Polymarket call the
// page makes is in this file: when Polymarket changes a route, only this file changes.
const GAMMA="https://gamma-api.polymarket.com";
const EVENT_PAGE="https://polymarket.com/event/";
const SLUGS_PER_REQUEST=40;   // keeps each URL near 2,000 characters

// The event's slug, when a feed item links to a Polymarket event page; otherwise null.
export function polymarketSlug(url){
  if(typeof url!=="string"||!url.startsWith(EVENT_PAGE))return null;
  return url.slice(EVENT_PAGE.length).split(/[/?#]/)[0]||null;
}

const pct=p=>p<0.005?"<1%":p>0.995?">99%":`${Math.round(p*100)}%`;

// A market's first outcome ("Yes", or a team's name) and its price.
function lead(m){
  try{
    const names=JSON.parse(m.outcomes||"[]"),prices=JSON.parse(m.outcomePrices||"[]");
    const p=Number(prices[0]);
    return Number.isFinite(p)?{name:names[0]||"Yes",p}:null;
  }catch{return null;}
}

// One line for an event, ordered as polymarket.com orders it: by price when the event says
// sortBy "price" (a field of candidates), otherwise by each market's place in the series (dates).
// Markets not yet trading (active false: the 50% "Other" placeholder of a field) are left out.
function nowLine(e){
  if(e.closed)return "closed";
  const markets=e.markets||[];
  const open=markets.map(m=>({m,l:lead(m)})).filter(x=>x.m.active!==false&&!x.m.closed&&x.l);
  if(!open.length)return markets.length?"all markets closed":null;
  if(markets.length===1)return `${open[0].l.name} ${pct(open[0].l.p)}`;
  open.sort(e.sortBy==="price"?(a,b)=>b.l.p-a.l.p:(a,b)=>Number(a.m.groupItemThreshold||0)-Number(b.m.groupItemThreshold||0));
  const shown=open.slice(0,3).map(({m,l})=>`${m.groupItemTitle||m.question} ${pct(l.p)}`);
  return shown.join(" · ")+(open.length>3?` · +${open.length-3} more`:"");
}

// slug → line, for every slug Polymarket still knows. Throws if Polymarket cannot be reached.
export async function polymarketNow(slugs){
  const unique=[...new Set(slugs)],out=new Map();
  for(let i=0;i<unique.length;i+=SLUGS_PER_REQUEST){
    const chunk=unique.slice(i,i+SLUGS_PER_REQUEST);
    const qs=new URLSearchParams(chunk.map(s=>["slug",s]));
    qs.set("limit",String(chunk.length));
    const r=await fetch(`${GAMMA}/events?${qs}`,{cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    for(const e of await r.json()){const line=nowLine(e);if(e.slug&&line)out.set(e.slug,line);}
  }
  return out;
}
