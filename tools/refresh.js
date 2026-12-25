// Reads the official game, then rebuilds data.json. Runs by itself on GitHub (see .github/workflows/refresh.yml).
// Between gameweeks: a full rebuild. While a gameweek is being played: only prices, injuries, cards and ownership move,
// because half a gameweek of minutes and points would spoil the estimates.
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process");
const RAW=__dirname+"/raw/",OUT=path.join(__dirname,"..","data.json"),API="https://fantasy.premierleague.com/api/",id=JSON.parse(fs.readFileSync(__dirname+"/team.json")).entry;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(p,name){let err;for(let k=0;k<4;k++){try{const r=await fetch(API+p,{headers:{"User-Agent":"Mozilla/5.0"},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error("HTTP "+r.status);const j=await r.json();if(name)fs.writeFileSync(RAW+name+".json",JSON.stringify(j));return j}catch(e){err=e;await wait(3000*(k+1))}}throw Error(p+": "+err.message)}
// every try is written down, worked or not, and the app shows the list. The live site holds the newest copy.
const SITE="https://838matthew.github.io/floodlit/",LOG=path.join(__dirname,"..","log.json"),old=async n=>{try{const r=await fetch(SITE+n+"?"+Date.now(),{signal:AbortSignal.timeout(15000)});return r.ok?await r.json():null}catch{return null}};
const note=e=>{let L=[];try{L=JSON.parse(fs.readFileSync(LOG))}catch{}fs.writeFileSync(LOG,JSON.stringify([{at:new Date().toISOString(),...e},...L].slice(0,40)))};
const flagOf=p=>p.st=="a"&&(p.ch==null||p.ch==100)?"no flag":p.st=="s"?"banned":p.ch?p.ch+"%":"out",m1=v=>"£"+(v/10).toFixed(1)+"m";
function changes(a,b){if(!a)return[];const A=Object.fromEntries(a.players.map(p=>[p.id,p])),mine=new Set([...b.sq.ids,...b.seed.watch]),out=[];let pr=0,fl=0;
 for(const p of b.players){const o=A[p.id];if(!o)continue;const c=o.cost!=p.cost,f=flagOf(o)!=flagOf(p);if(c)pr++;if(f)fl++;if(!mine.has(p.id))continue;if(c)out.push(`${p.n} ${m1(o.cost)} to ${m1(p.cost)}`);if(f)out.push(`${p.n} ${flagOf(o)} to ${flagOf(p)}`)}
 if(pr)out.push(`${pr} price${pr>1?"s":""} changed in the league`);if(fl)out.push(`${fl} flag${fl>1?"s":""} changed in the league`);return out}
// While the games are on: the real team, its points so far and the scores. A failure here never stops the rest.
async function live(d,b,ev,E){try{const g=ev.id,sn=Object.fromEntries(b.teams.map(t=>[t.id,t.short_name])),k=await get(`entry/${id}/event/${g}/picks/`),L=await get(`event/${g}/live/`),F=await get(`fixtures/?event=${g}`),S=Object.fromEntries(L.elements.map(e=>[e.id,e.stats]));
 d.live={gw:g,at:new Date().toISOString(),avg:ev.average_entry_score||0,hits:k.entry_history.event_transfers_cost||0,chip:k.active_chip||null,tr:k.entry_history.event_transfers||0,bank:k.entry_history.bank,picks:k.picks.map(p=>[p.element,p.multiplier,p.is_captain?1:0,p.is_vice_captain?1:0]),p:Object.fromEntries(k.picks.map(p=>[p.element,[S[p.element]?.total_points||0,S[p.element]?.minutes||0]])),
  fx:F.map(f=>[sn[f.team_h],sn[f.team_a],f.kickoff_time,f.finished_provisional||f.finished?2:f.started?1:0,f.team_h_score,f.team_a_score])}}catch(e){console.log("no live points this time:",e.message)}}
// The person's own small league: positions, teams and points. The site is public, so nobody's name or number is ever written here;
// NAMES=1 is only for the private copy inside Claude.
async function each(L,f){const out=[];for(let i=0;i<L.length;i+=5)out.push(...await Promise.all(L.slice(i,i+5).map(f)));return out}
async function league(was,g,S,play){try{if(!play&&!process.env.NAMES&&was&&was.gw==g&&!was.play)return was;const L=(await get(`entry/${id}/`)).leagues.classic.filter(l=>l.league_type=="x"&&l.rank_count>1&&l.rank_count<=50).sort((a,b)=>b.rank_count-a.rank_count)[0];if(!L)return null;
 const st=(await get(`leagues-classic/${L.id}/standings/`)).standings.results,rows=await each(st,async e=>{const k=await get(`entry/${e.entry}/event/${g}/picks/`).catch(()=>null);if(!k)return null;const h=k.entry_history,pts=k.picks.reduce((s,p)=>s+(S[p.element]?.total_points||0)*p.multiplier,0)-(h.event_transfers_cost||0),base=play?(await get(`entry/${e.entry}/event/${g-1}/picks/`).catch(()=>({entry_history:{total_points:0}}))).entry_history.total_points:0;
  return{r:e.rank,lr:e.last_rank,tot:play?base+pts:e.total,gp:play?pts:e.event_total,base,chip:k.active_chip||null,me:e.entry==id?1:0,p:k.picks.map(p=>[p.element,p.multiplier]),...(process.env.NAMES?{n:e.player_name,tn:e.entry_name}:{})}});
 const R=rows.filter(Boolean);if(play){[...R].sort((a,b)=>b.base-a.base).forEach((x,i)=>x.lr=i+1);R.sort((a,b)=>b.tot-a.tot).forEach((x,i)=>x.r=i+1)}for(const x of R)delete x.base;
 return{gw:g,play:play?1:0,at:new Date().toISOString(),of:st.length,rows:R,...(process.env.NAMES?{n:L.name}:{})}}catch(e){console.log("no league this time:",e.message);return was||null}}
// The person's season so far, one row a gameweek: [gameweek, points, overall rank, left on the bench, hits, average, captain, captain's points, best player, best player's points]
async function season(was,b,hist,lv){const old=Object.fromEntries((was||[]).map(x=>[x[0],x]));return each(hist.current,async h=>{const o=old[h.event];if(o&&o[2]==h.overall_rank&&o[1]==h.points)return o;const k=await get(`entry/${id}/event/${h.event}/picks/`).catch(()=>null),S=lv(h.event),pt=p=>S[p.element]?.total_points||0,x=k?k.picks.filter(p=>p.multiplier>0):[],c=x.find(p=>p.multiplier>1),m=x.reduce((a,p)=>!a||pt(p)>pt(a)?p:a,null);
 return[h.event,h.points,h.overall_rank,h.points_on_bench,h.event_transfers_cost,b.events.find(e=>e.id==h.event).average_entry_score,c?c.element:0,c?pt(c):0,m?m.element:0,m?pt(m):0]})}
// Every deadline still to come, for the phone's calendar
function calendar(b){const z=s=>s.replace(/[-:]|\.\d+/g,""),T=b.events.filter(e=>new Date(e.deadline_time)>Date.now()-864e5);
 fs.writeFileSync(path.join(__dirname,"..","deadlines.ics"),["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Floodlit//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH","X-WR-CALNAME:FPL deadlines","REFRESH-INTERVAL;VALUE=DURATION:PT12H","X-PUBLISHED-TTL:PT12H",...T.flatMap(e=>["BEGIN:VEVENT",`UID:gw${e.id}-deadline@floodlit`,`DTSTAMP:${z(new Date().toISOString())}`,`DTSTART:${z(e.deadline_time)}`,`DTEND:${z(new Date(+new Date(e.deadline_time)+9e5).toISOString())}`,`SUMMARY:FPL deadline\\, Gameweek ${e.id}`,`URL:${SITE}`,"TRANSP:TRANSPARENT",...["P1D","PT2H"].flatMap(t=>["BEGIN:VALARM","ACTION:DISPLAY",`DESCRIPTION:FPL deadline\\, Gameweek ${e.id}`,`TRIGGER:-${t}`,"END:VALARM"]),"END:VEVENT"]),"END:VCALENDAR",""].join("\r\n"))}
const H1=g=>Object.fromEntries(JSON.parse(fs.readFileSync(RAW+"live"+g+".json")).elements.map(e=>[e.id,e.stats]));
// When a gameweek ends: what was forecast before it against what happened
function card(was,now,b,ev,S){const old=(was&&was.cards)||[];if(!was||was.gw!=ev.id||old.some(c=>c.gw==ev.id))return old;
 const k=JSON.parse(fs.readFileSync(RAW+`entry_${id}_event_${ev.id}_picks.json`)),P=Object.fromEntries(was.players.map(p=>[p.id,p])),L=k.picks.filter(p=>p.multiplier>0).map(p=>[p.element,P[p.element]?P[p.element].g[0]:0,S[p.element].total_points,p.multiplier]);
 const top=[...was.players].filter(p=>S[p.id]&&p.min>=45).sort((a,c)=>c.g[0]-a.g[0]),avg=L=>+(L.reduce((s,p)=>s+S[p.id].total_points,0)/(L.length||1)).toFixed(1);
 return[{gw:ev.id,you:k.entry_history.points-(k.entry_history.event_transfers_cost||0),avg:ev.average_entry_score,exp:+L.reduce((s,x)=>s+x[1]*x[3],0).toFixed(1),p:L,top:avg(top.slice(0,20)),all:avg(top)},...old].slice(0,22)}
// Everything is built first, then checked against a second reading of the official game. Only a copy that passes is kept.
const {verify,buys,sellAt}=require("./verify.js"),cfg=JSON.parse(fs.readFileSync(__dirname+"/team.json"));
async function again(d,done){const [b,f,picks,hist,transfers]=[await get("bootstrap-static/"),await get("fixtures/"),await get(`entry/${id}/event/${done}/picks/`),await get(`entry/${id}/history/`),await get(`entry/${id}/transfers/`)];return{b,f,picks,hist,transfers,override:cfg.override}}
// the official facts about every player, put in last so they are seconds old when they are checked
function factsIn(d,b){const E=Object.fromEntries(b.elements.map(e=>[e.id,e])),sn=Object.fromEntries(b.teams.map(t=>[t.id,t.short_name]));d.players=d.players.filter(p=>E[p.id]);
  for(const p of d.players){const e=E[p.id],pr=(e.price_change_projections||[]).slice(0,3).map(x=>Math.round(+x.projected_percent));if(e.team!=p.tm)Object.assign(p,{tm:e.team,c:sn[e.team],fx:[],g:p.g.map(()=>0)}); // changed clubs mid-week: no forecast until the next full rebuild
   Object.assign(p,{cost:e.now_cost,pts:e.total_points,own:+e.selected_by_percent,st:e.status,ch:e.chance_of_playing_next_round,news:e.news,na:e.news?e.news_added:null,yc:e.yellow_cards,rc:e.red_cards,pp:pr[0]||0,ps:pr})}
  return E}
async function make(was){
 const b=await get("bootstrap-static/","bootstrap-static");if(!b.elements||b.elements.length<300)throw Error("the player list looks wrong");
 calendar(b);const next=b.events.find(e=>e.is_next),last=next&&b.events.find(e=>e.id==next.id-1);
 if(!next||!last||!last.finished||!last.data_checked){const d=JSON.parse(fs.readFileSync(OUT)),E=Object.fromEntries(b.elements.map(e=>[e.id,e]));
  d.deadlines=b.events.filter(e=>e.id>=d.gw).map(e=>[e.id,e.deadline_time]);
  await live(d,b,last,E);if(d.live&&d.live.gw==last.id){const S=Object.fromEntries((await get(`event/${last.id}/live/`)).elements.map(e=>[e.id,e.stats]));d.league=await league(d.league,last.id,S,1)}
  const buy=buys(await get(`entry/${id}/transfers/`));const E2=factsIn(d,await get("bootstrap-static/"));for(const [,i,c] of cfg.override&&cfg.override.after==d.gw-1?cfg.override.moves:[])buy[i]=buy[i]??c;for(const i of new Set([...d.sq.ids,...(d.live?.picks||[]).map(x=>x[0])]))if(E2[i])d.sq.sell[i]=sellAt(E2[i],buy[i]);
  d.flags=new Date().toISOString();d.pd=((b.game_config||{}).settings||{}).price_change_deadlines||[];return{d,play:1,done:d.gw-1}}
 const done=last.id;await get("fixtures/","fixtures");await get(`entry/${id}/history/`,`entry_${id}_history`);await get(`entry/${id}/transfers/`,`entry_${id}_transfers`);
 for(const g of[done-1,done])await get(`entry/${id}/event/${g}/picks/`,`entry_${id}_event_${g}_picks`);
 for(let g=1;g<=done;g++){await get(`event/${g}/live/`,"live"+g);await wait(250)}
 console.log(execFileSync(process.execPath,[__dirname+"/build.js"],{encoding:"utf8"}));const now=JSON.parse(fs.readFileSync(OUT));now.cards=card(was,now,b,last,H1(done));now.league=await league(was.league,done,H1(done),0);now.season=await season(was.season,b,JSON.parse(fs.readFileSync(RAW+`entry_${id}_history.json`)),H1);
 const fh=JSON.parse(fs.readFileSync(RAW+`entry_${id}_history.json`)).chips.some(c=>c.name=="freehit"&&c.event==done);return{d:now,play:0,done:fh?done-1:done}}
let GOOD=null; // the last copy that passed, put back if this one fails
(async()=>{const was=await old("data.json")||JSON.parse(fs.readFileSync(OUT)),log=await old("log.json");if(log)fs.writeFileSync(LOG,JSON.stringify(log));if(was.read>JSON.parse(fs.readFileSync(OUT)).read)fs.writeFileSync(OUT,JSON.stringify(was));
 GOOD=fs.readFileSync(OUT);fs.mkdirSync(RAW,{recursive:true});
 for(let k=0;;k++){const m=await make(was),v=verify(m.d,await again(m.d,m.done),was,m.play); // a price can change between the two readings, so a miss is tried once more from the start
  if(v.ok){m.d.check=v.check;fs.writeFileSync(OUT,JSON.stringify(m.d));note({ok:1,...(m.play?{play:1}:{}),n:v.check.facts,ch:changes(was,m.d)});return console.log("checked",v.check.facts,"facts",JSON.stringify(v.check.items))}
  console.log("did not match:",v.bad.join(" | "));fs.writeFileSync(OUT,GOOD);if(k>=(m.play?2:1))throw Object.assign(Error("the second reading did not match"),{why:"match"});await wait(5000)}
})().catch(e=>{console.error("STOPPED, the old numbers stay:",e.message);if(GOOD)fs.writeFileSync(OUT,GOOD);note({ok:0,...(e.why?{why:e.why}:{})})});
