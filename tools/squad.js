// Turns the official files into records and into the person's own fifteen. Nothing here is estimated.
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),num=v=>+v||0,FL={sum};
// one row per player and gameweek: [gw,min,pts,goals,assists,clean sheet,defcon points won,defensive actions,xg,xa,bonus,conceded,started,[fixtures]]
FL.rows=lives=>{const H={};for(const [gw,live] of lives)for(const e of live.elements){const s=e.stats;if(!e.explain.length)continue;
 (H[e.id]=H[e.id]||[]).push([gw,s.minutes,s.total_points,s.goals_scored,s.assists,s.clean_sheets,e.explain.filter(f=>f.stats.some(x=>x.identifier=="defensive_contribution"&&x.points>0)).length,num(s.defensive_contribution),num(s.expected_goals),num(s.expected_assists),s.bonus,s.goals_conceded,s.starts||0,e.explain.map(f=>f.fixture)])}return H};
FL.squad=function(d){ // d: boot,picks,transfers,history,override
 const P=Object.fromEntries(d.boot.elements.map(e=>[e.id,e]));let ids=d.picks.picks.map(p=>p.element),cap=(d.picks.picks.find(p=>p.is_captain)||{}).element,vice=(d.picks.picks.find(p=>p.is_vice_captain)||{}).element;
 const gw=d.picks.entry_history.event;let bank=d.picks.entry_history.bank;
 const buy={};for(const t of [...d.transfers].sort((a,b)=>a.time<b.time?-1:1))buy[t.element_in]=t.element_in_cost;
 let ft=1;for(const h of d.history.current){if(h.event==1)continue;const chip=(d.history.chips||[]).find(c=>c.event==h.event&&/wildcard|freehit/.test(c.name));ft=chip?ft:Math.min(5,Math.max(0,ft-h.event_transfers)+1);} // free transfers ready for the next gameweek
 const o=d.override;if(o&&o.after==gw){for(const [a,b,cost] of o.moves){ids=ids.map(i=>i==a?b:i);buy[b]=cost;}bank=o.bank;ft-=o.moves.length;if(o.xi)ids=o.xi;}
 const sell=id=>{const e=P[id],b=buy[id]??(e.now_cost-e.cost_change_start);return e.now_cost>b?b+Math.floor((e.now_cost-b)/2):e.now_cost;};
 return{ids,cap,vice,bank,ft,gw:gw+1,sell:Object.fromEntries(ids.map(i=>[i,sell(i)]))};};
module.exports={FL};
