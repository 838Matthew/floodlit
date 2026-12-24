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
const H1=g=>Object.fromEntries(JSON.parse(fs.readFileSync(RAW+"live"+g+".json")).elements.map(e=>[e.id,e.stats]));
// When a gameweek ends: what was forecast before it against what happened
function card(was,now,b,ev,S){const old=(was&&was.cards)||[];if(!was||was.gw!=ev.id||old.some(c=>c.gw==ev.id))return old;
 const k=JSON.parse(fs.readFileSync(RAW+`entry_${id}_event_${ev.id}_picks.json`)),P=Object.fromEntries(was.players.map(p=>[p.id,p])),L=k.picks.filter(p=>p.multiplier>0).map(p=>[p.element,P[p.element]?P[p.element].g[0]:0,S[p.element].total_points,p.multiplier]);
 const top=[...was.players].filter(p=>S[p.id]&&p.min>=45).sort((a,c)=>c.g[0]-a.g[0]),avg=L=>+(L.reduce((s,p)=>s+S[p.id].total_points,0)/(L.length||1)).toFixed(1);
 return[{gw:ev.id,you:k.entry_history.points-(k.entry_history.event_transfers_cost||0),avg:ev.average_entry_score,exp:+L.reduce((s,x)=>s+x[1]*x[3],0).toFixed(1),p:L,top:avg(top.slice(0,20)),all:avg(top)},...old].slice(0,22)}
(async()=>{const was=await old("data.json")||JSON.parse(fs.readFileSync(OUT)),log=await old("log.json");if(log)fs.writeFileSync(LOG,JSON.stringify(log));if(was.read>JSON.parse(fs.readFileSync(OUT)).read)fs.writeFileSync(OUT,JSON.stringify(was));
 fs.mkdirSync(RAW,{recursive:true});const b=await get("bootstrap-static/","bootstrap-static");if(!b.elements||b.elements.length<300)throw Error("the player list looks wrong");
 const next=b.events.find(e=>e.is_next),last=next&&b.events.find(e=>e.id==next.id-1);
 if(!next||!last||!last.finished||!last.data_checked){const d=JSON.parse(fs.readFileSync(OUT)),E=Object.fromEntries(b.elements.map(e=>[e.id,e]));
  for(const p of d.players){const e=E[p.id];if(!e)continue;const pr=(e.price_change_projections||[]).slice(0,3).map(x=>Math.round(+x.projected_percent));Object.assign(p,{cost:e.now_cost,own:+e.selected_by_percent,st:e.status,ch:e.chance_of_playing_next_round,news:e.news,na:e.news?e.news_added:null,yc:e.yellow_cards,rc:e.red_cards,pp:pr[0]||0,ps:pr})}
  await live(d,b,last,E);d.flags=new Date().toISOString();d.pd=((b.game_config||{}).settings||{}).price_change_deadlines||[];fs.writeFileSync(OUT,JSON.stringify(d));note({ok:1,play:1,ch:changes(was,d)});return console.log("gameweek in play: prices, injuries and cards updated")}
 const done=last.id;await get("fixtures/","fixtures");await get(`entry/${id}/history/`,`entry_${id}_history`);await get(`entry/${id}/transfers/`,`entry_${id}_transfers`);
 for(const g of[done-1,done])await get(`entry/${id}/event/${g}/picks/`,`entry_${id}_event_${g}_picks`);
 for(let g=1;g<=done;g++){await get(`event/${g}/live/`,"live"+g);await wait(250)}
 console.log(execFileSync(process.execPath,[__dirname+"/build.js"],{encoding:"utf8"}));const now=JSON.parse(fs.readFileSync(OUT));now.cards=card(was,now,b,last,H1(done));fs.writeFileSync(OUT,JSON.stringify(now));note({ok:1,ch:changes(was,now)})})().catch(e=>{console.error("STOPPED, the old numbers stay:",e.message);note({ok:0})});
