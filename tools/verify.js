// Reads the official game a second time and compares every fact about to be shown with it. One wrong fact stops the update,
// so the last good numbers stay online. The app shows the result under "Up to date?".
const SN=b=>Object.fromEntries(b.teams.map(t=>[t.id,t.short_name]));
function buys(transfers){const o={};for(const t of[...transfers].sort((a,b)=>a.time<b.time?-1:1))o[t.element_in]=t.element_in_cost;return o}
const sellAt=(e,buy)=>{const b=buy??e.now_cost-e.cost_change_start;return e.now_cost>b?b+Math.floor((e.now_cost-b)/2):e.now_cost};
// d: what will be shown. o: {b,f,picks,hist,transfers,override} fresh from the official game. was: what is shown now. play: a gameweek is on
function verify(d,o,was,play,now=Date.now()){
 const E=Object.fromEntries(o.b.elements.map(e=>[e.id,e])),sn=SN(o.b),bad=[],items=[];let facts=0;
 const item=(key,n,wrong,soft)=>{if(!/sense|jumps|odds/.test(key))facts+=n;if(wrong.length&&!soft)bad.push(`${key}: ${wrong.slice(0,3).join("; ")}${wrong.length>3?` and ${wrong.length-3} more`:""}`);items.push([key,n,wrong.length])};
 const each=(key,f)=>{const w=[];for(const p of d.players){const e=E[p.id];if(!e){w.push(`${p.n} is not in the game`);continue}const x=f(p,e);if(x)w.push(`${p.n} ${x}`)}item(key,d.players.length,w)};
 if(d.players.length<300)bad.push("too few players");if(new Set(d.players.map(p=>p.id)).size!=d.players.length)bad.push("a player is listed twice");
 if(o.b.teams.length!=20||new Set(d.players.map(p=>p.c)).size!=20)bad.push("there are not 20 clubs");
 const miss=o.b.elements.filter(e=>e.can_select!==false&&e.status!="u"&&!d.players.some(p=>p.id==e.id));if(!play&&miss.length)bad.push(miss.length+" players are missing");
 each("prices",(p,e)=>p.cost!=e.now_cost&&`${p.cost}, should be ${e.now_cost}`);
 each("points",(p,e)=>p.pts!=e.total_points&&`${p.pts}, should be ${e.total_points}`);
 each("flags",(p,e)=>(p.st!=e.status||p.ch!==e.chance_of_playing_next_round||(p.news||"")!=(e.news||""))&&"has a different flag");
 each("cards",(p,e)=>(p.yc!=e.yellow_cards||p.rc!=e.red_cards)&&"has different cards");
 each("clubs",(p,e)=>p.c!=sn[e.team]&&`plays for ${sn[e.team]}`);
 // fixtures: every game listed for every player exists, and none is left out. A game moved during a gameweek is only reported, as the advice waits for its end
 const by={};for(const f of o.f)if(f.event)for(const [t,x,h] of[[f.team_h,f.team_a,1],[f.team_a,f.team_h,0]])(by[sn[t]]=by[sn[t]]||[]).push([f.event,sn[x],h].join());
 const W=[],n=d.players[0].g.length;let games=0;for(const p of d.players){const mineF=p.fx.map(x=>x.slice(0,3).join()),want=(by[p.c]||[]).filter(k=>+k.split(",")[0]>=d.gw&&+k.split(",")[0]<d.gw+n);games+=want.length;if(mineF.length!=want.length||mineF.some(k=>!want.includes(k)))W.push(`${p.n}'s games`)}item("fixtures",games,W,play);
 const dl=Object.fromEntries(o.b.events.map(e=>[e.id,e.deadline_time]));item("deadlines",d.deadlines.length,d.deadlines.filter(x=>dl[x[0]]!=x[1]).map(x=>"Gameweek "+x[0]));
 // the person's own team: the official fifteen, with any transfer they reported on top, and the money must add up
 {const w=[],buy=buys(o.transfers),P=o.picks.picks.map(p=>p.element);let ids=[...P],bank=o.picks.entry_history.bank;const v=o.override&&o.override.after==o.picks.entry_history.event?o.override:null;
  if(v)for(const [a,b,c] of v.moves){if(!ids.includes(a))w.push("a reported transfer sells someone not owned");bank+=sellAt(E[a],buy[a])-c;ids=ids.map(i=>i==a?b:i);buy[b]=c}
  if([...ids].sort().join()!=[...d.sq.ids].sort().join())w.push("the 15 players differ");if(v?Math.abs(bank-d.sq.bank)>1:bank!=d.sq.bank)w.push(`bank ${d.sq.bank}, should be ${bank}`);
  for(const i of d.sq.ids)if(d.sq.sell[i]!=sellAt(E[i],buy[i]))w.push(`${E[i].web_name}'s selling price`);
  if(d.start.length!=11||d.start.some(i=>!d.sq.ids.includes(i))||!d.start.includes(d.sq.cap)||!d.start.includes(d.sq.vice))w.push("the eleven or its captains");const h=o.hist.current.at(play&&o.hist.current.at(-1).event>=d.gw?-2:-1);if(h&&(h.total_points!=d.total||h.overall_rank!=d.rank))w.push("total points or rank");item("team",32,w)}
 // forecasts cannot be checked against a fact, but they can be impossible
 {const w=[];let k=0;for(const p of d.players){for(const x of p.fx){k+=5;if(!(x[3]>=-1&&x[3]<=16))w.push(p.n+" likely points");if([4,5,6,7].some(i=>!(x[i]>=0&&x[i]<=.95)))w.push(p.n+" chances")}if(p.st!="a"&&p.ch===0&&!play&&p.g[0]>.05)w.push(p.n+" is out but has points")}item("sense",k,w)}
 // a price moves by 0.1 a day at most
 if(was&&was.players){const A=Object.fromEntries(was.players.map(p=>[p.id,p])),days=Math.ceil((now-Date.parse(was.flags||was.read))/864e5)+1,w=d.players.filter(p=>A[p.id]&&Math.abs(A[p.id].cost-p.cost)>days).map(p=>p.n);item("jumps",d.players.length,w)}
 // published odds: the two sites must agree within eight points, for all 20 clubs, and be no older than five days
 if(d.odds){const w=[],c=Object.values(d.odds.cs);if(c.length!=20||c.some(v=>!(v>.02&&v<.8)))w.push("the clean sheet list");if((d.odds.gap||0)>8)w.push("the two sites disagree");if(d.odds.p.some(x=>!E[x[0]]||!(x[2]>.02&&x[2]<.9)))w.push("the scorer list");item("odds",c.length*2+d.odds.p.length,w);const age=(now-Date.parse(d.odds.read))/864e5;if(age>5)items.push(["oddsold",0,1])}
 return{ok:!bad.length,bad,check:{at:new Date(now).toISOString(),facts,items}};
}
module.exports={verify,buys,sellAt};
