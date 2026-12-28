// Reads the official game a second time and compares every fact about to be shown with it. One wrong fact stops the update,
// so the last good numbers stay online. The app shows the result under "Up to date?".
const SN=b=>Object.fromEntries(b.teams.map(t=>[t.id,t.short_name]));
function buys(transfers){const o={};for(const t of[...transfers].sort((a,b)=>a.time<b.time?-1:1))o[t.element_in]=t.element_in_cost;return o}
const sellAt=(e,buy)=>{const b=buy??e.now_cost-e.cost_change_start;return e.now_cost>b?b+Math.floor((e.now_cost-b)/2):e.now_cost};
// d: what will be shown. o: {b,f,picks,hist,transfers,override} fresh from the official game. was: what is shown now. play: a gameweek is on
function verify(d,o,was,play,now=Date.now()){
 const E=Object.fromEntries(o.b.elements.map(e=>[e.id,e])),sn=SN(o.b),bad=[],items=[];let facts=0;
 const item=(key,n,wrong,soft)=>{if(!/jumps|odds/.test(key))facts+=n;if(wrong.length&&!soft)bad.push(`${key}: ${wrong.slice(0,3).join("; ")}${wrong.length>3?` and ${wrong.length-3} more`:""}`);items.push([key,n,wrong.length])};
 const each=(key,f)=>{const w=[];for(const p of d.players){const e=E[p.id];if(!e){w.push(`${p.n} is not in the game`);continue}const x=f(p,e);if(x)w.push(`${p.n} ${x}`)}item(key,d.players.length,w)};
 if(d.players.length<300)bad.push("too few players");if(new Set(d.players.map(p=>p.id)).size!=d.players.length)bad.push("a player is listed twice");
 if(o.b.teams.length!=20||new Set(d.players.map(p=>p.c)).size!=20)bad.push("there are not 20 clubs");
 const miss=o.b.elements.filter(e=>e.can_select!==false&&e.status!="u"&&!d.players.some(p=>p.id==e.id));if(!play&&miss.length)bad.push(miss.length+" players are missing");
 each("prices",(p,e)=>p.cost!=e.now_cost&&`${p.cost}, should be ${e.now_cost}`);
 each("points",(p,e)=>p.pts!=e.total_points&&`${p.pts}, should be ${e.total_points}`);
 each("flags",(p,e)=>(p.st!=e.status||p.ch!==e.chance_of_playing_next_round||(p.news||"")!=(e.news||""))&&"has a different flag");
 each("cards",(p,e)=>(p.yc!=e.yellow_cards||p.rc!=e.red_cards)&&"has different cards");
 each("clubs",(p,e)=>p.c!=sn[e.team]&&`plays for ${sn[e.team]}`);
 // fixtures: every game listed for every club exists, with the official rating, and none is left out. A game moved during a gameweek is only reported
 const W=[];let games=0;for(const t of o.b.teams){const want=o.f.filter(x=>x.event>=d.gw&&x.event<d.gw+5&&(x.team_h==t.id||x.team_a==t.id)).map(x=>(x.team_h==t.id?[x.event,sn[x.team_a],1,x.team_h_difficulty]:[x.event,sn[x.team_h],0,x.team_a_difficulty]).join()),got=(d.run[t.short_name]||[]).map(x=>x.join());games+=want.length;if([...want].sort().join("|")!=[...got].sort().join("|"))W.push(t.name+"'s games")}item("fixtures",games,W,play);
 // the season's records: every player's games must add up to the official season totals
 if(!play){let n=0;const w=[];for(const p of d.players){const e=E[p.id];if(!e)continue;const S=i=>p.h.reduce((s,r)=>s+r[i],0);for(const [i,v,k] of[[2,e.minutes,"minutes"],[3,e.total_points,"points"],[4,e.goals_scored,"goals"],[5,e.assists,"assists"],[6,e.clean_sheets,"clean sheets"],[11,e.bonus,"bonus"],[13,e.starts,"starts"]]){n++;if(S(i)!=v)w.push(`${p.n}'s ${k} add up to ${S(i)}, should be ${v}`)}for(const [i,v,k] of[[9,+e.expected_goals,"xG"],[10,+e.expected_assists,"xA"]]){n++;if(Math.abs(S(i)-v)>.06)w.push(`${p.n}'s ${k}`)}}item("records",n,w)}
 // club results: goals scored and let in by all twenty clubs must balance, and match the official scores
 {const w=[];let sc=0,co=0,n=0;for(const c in d.clubs)for(const k of["h","a"]){sc+=d.clubs[c][k][1];co+=d.clubs[c][k][2];n+=4}const G=o.f.filter(x=>x.finished&&x.event<d.gw),T=G.reduce((s,x)=>s+x.team_h_score+x.team_a_score,0);if(!play&&(sc!=T||co!=T))w.push(`goals ${sc} and ${co}, should be ${T}`);for(const t of o.b.teams){const P=G.filter(x=>x.team_h==t.id||x.team_a==t.id).length,q=d.clubs[t.short_name];if(!play&&(!q||q.h[0]+q.a[0]!=P))w.push(t.name+"'s games played")}item("results",n,w)}
 const dl=Object.fromEntries(o.b.events.map(e=>[e.id,e.deadline_time]));item("deadlines",d.deadlines.length,d.deadlines.filter(x=>dl[x[0]]!=x[1]).map(x=>"Gameweek "+x[0]));
 // the person's own team: the official fifteen, with any transfer they reported on top, and the money must add up
 {const w=[],buy=buys(o.transfers),P=o.picks.picks.map(p=>p.element);let ids=[...P],bank=o.picks.entry_history.bank;const v=o.override&&o.override.after==o.picks.entry_history.event?o.override:null;
  if(v)for(const [a,b,c] of v.moves){if(!ids.includes(a))w.push("a reported transfer sells someone not owned");bank+=sellAt(E[a],buy[a])-c;ids=ids.map(i=>i==a?b:i);buy[b]=c}
  if([...ids].sort().join()!=[...d.sq.ids].sort().join())w.push("the 15 players differ");if(v?Math.abs(bank-d.sq.bank)>1:bank!=d.sq.bank)w.push(`bank ${d.sq.bank}, should be ${bank}`);
  for(const i of d.sq.ids)if(d.sq.sell[i]!=sellAt(E[i],buy[i]))w.push(`${E[i].web_name}'s selling price`);
  if(d.start.length!=11||d.start.some(i=>!d.sq.ids.includes(i))||!d.start.includes(d.sq.cap)||!d.start.includes(d.sq.vice))w.push("the eleven or its captains");const h=o.hist.current.at(play&&o.hist.current.at(-1).event>=d.gw?-2:-1);const prev=h&&o.hist.current.find(x=>x.event==h.event-1);if(prev&&prev.total_points+h.points-h.event_transfers_cost!=h.total_points)w.push("the season total does not add up"); // the official game can be halfway through its own update
  if(h&&(h.total_points!=d.total||h.overall_rank!=d.rank))w.push("total points or rank");item("team",32,w)}
 // a price moves by 0.1 a day at most
 if(was&&was.players){const A=Object.fromEntries(was.players.map(p=>[p.id,p])),days=Math.ceil((now-Date.parse(was.flags||was.read))/864e5)+1,w=d.players.filter(p=>A[p.id]&&Math.abs(A[p.id].cost-p.cost)>days).map(p=>p.n);item("jumps",d.players.length,w)}
 // published odds: all 20 clubs, and no older than five days
 if(d.odds){const w=[],c=Object.values(d.odds.cs);if(c.length!=20||c.some(v=>v.length!=1||v.some(x=>!(x>=2&&x<=80))))w.push("the clean sheet list");if((d.odds.p.length&&d.odds.p.length<10)||d.odds.p.some(x=>!E[x[0]]||!(x[2]>.02&&x[2]<.9)))w.push("the scorer list");if((d.odds.prices||[]).some(x=>!E[x.id]||!/^(\d+\/\d+|[+-]\d{3,}|\d{1,2}%)$/.test(x.p)||!/^https:\/\//.test(x.u)))w.push("the bookmakers' prices");item("odds",c.length+d.odds.p.length+(d.odds.prices||[]).length,w);if((now-Date.parse(d.odds.read))/864e5>5)items.push(["oddsold",0,1])}
 if(d.books){const L=Object.entries(d.books.p),w=[];if(L.some(([i,v])=>!E[i]||Object.values(v).some(x=>!x.length||x.some(y=>!(y[1]>1&&y[1]<=1001)))))w.push("the bookmakers' list");item("odds",L.length,w)}
 return{ok:!bad.length,bad,check:{at:new Date(now).toISOString(),facts,items}};
}
module.exports={verify,buys,sellAt};
