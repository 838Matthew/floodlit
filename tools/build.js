// Reads the saved official files in raw/ and writes site/data.json
const fs=require("fs"),{FL}=require("../squad.js"),R=n=>JSON.parse(fs.readFileSync(__dirname+"/raw/"+n+".json"));
const b=R("bootstrap-static"),f=R("fixtures"),next=b.events.find(e=>e.is_next),gw=next.id,done=gw-1;
const H=FL.rows([...Array(done)].map((_,i)=>[i+1,R("live"+(i+1))]));
const cfg=JSON.parse(fs.readFileSync(__dirname+"/team.json")),sn=Object.fromEntries(b.teams.map(t=>[t.id,t.short_name]));
// a Free Hit team lasts one week, so the week after it starts from the team before it
const fh=R(`entry_${cfg.entry}_history`).chips.some(c=>c.name=="freehit"&&c.event==done),from=fh?done-1:done,picks=R(`entry_${cfg.entry}_event_${from}_picks`);picks.entry_history.event=done;
const sq=FL.squad({boot:b,picks,transfers:R(`entry_${cfg.entry}_transfers`),history:R(`entry_${cfg.entry}_history`),override:cfg.override});
// ---- other people's forecasts, checked before use: outside/ holds bookmaker clean sheet chances, bookmaker scorers and a second model
const tid=Object.fromEntries(b.teams.map(t=>[t.short_name,t.id])),X=n=>fs.readFileSync(__dirname+"/outside/"+n,"utf8").trim().split("\n");
let outside=null,odds={},oddsGap=0;
if(fs.existsSync(__dirname+"/outside/market"+gw+".txt")){const cfgO=JSON.parse(fs.readFileSync(__dirname+"/outside/read.json"));outside={goals:{},players:{[gw]:{}}};const Q={};
 for(const l of X("premproj.txt"))Q[l.slice(0,3)]=l.slice(4).split("|").map(x=>x.split(" "));
 const fxOf=(t,g)=>f.filter(x=>x.event==g&&(x.team_h==tid[t]||x.team_a==tid[t]));
 for(const t in Q)Q[t].forEach((x,k)=>{const g=cfgO.from+k,F=fxOf(t,g);if(F.length!=1||tid[x[0]]!=(F[0].team_h==tid[t]?F[0].team_a:F[0].team_h))throw Error("outside fixture mismatch "+t+" "+g);if(Math.abs(Math.exp(-Q[x[0]][k][3])*100-x[2])>3)console.log("odd line",t,g);(outside.goals[g]=outside.goals[g]||{})[tid[t]]=+x[3];});
 for(const l of X("market"+gw+".txt")){const t=l.slice(0,3),v=l.slice(4).split(" ").map(Number),p=v.reduce((a,c)=>a+c,0)/v.length/100;odds[t]=p;oddsGap=Math.max(oddsGap,Math.max(...v)-Math.min(...v));const o=tid[Q[t][gw-cfgO.from][0]];outside.goals[gw][o]=.35*outside.goals[gw][o]-.65*Math.log(p);}
 for(const [i,k,p] of JSON.parse(fs.readFileSync(__dirname+"/outside/scorers"+gw+".json")))(outside.players[gw][i]=outside.players[gw][i]||{})[k]=-Math.log(1-p)*.93;}
const m=FL.model(b,f,H,done,outside),tab=FL.table(b,f,m,gw,4),r2=x=>Math.round(x*100)/100;
// ---- every club's next games rated good (2), average (1) or hard (0), a third of all games each. Only the opponent and the venue count, not how good the club
// itself is: the forecast goals are split into each club's attack, each club's defence and home advantage, and a game is rated on the opponent's half.
const RG={};for(const t of b.teams)RG[t.id]=tab[b.elements.find(x=>x.team==t.id).id].fx.map(x=>({gw:x.gw,op:x.op,home:x.home,at:t.id,y:Math.log(x.la)}));
const allG=Object.values(RG).flat(),AT={},DE={},avgOf=(L,v)=>L.reduce((s,g)=>s+v(g),0)/(L.length||1);let hm=0;for(const t in RG)AT[t]=DE[t]=0;
for(let k=0;k<60;k++){for(const t in RG)AT[t]=avgOf(RG[t],g=>g.y-DE[g.op]-(g.home?hm:0));for(const t in RG)DE[t]=avgOf(allG.filter(g=>g.op==t),g=>g.y-AT[g.at]-(g.home?hm:0));hm=avgOf(allG.filter(g=>g.home),g=>g.y-AT[g.at]-DE[g.op]);}
allG.forEach(g=>{g.att=DE[g.op]+(g.home?hm:0);g.def=AT[g.op]+(g.home?0:hm);});
const place=(k,up)=>{const s=[...allG].sort((a,b)=>up?a[k]-b[k]:b[k]-a[k]);s.forEach((g,i)=>g["r"+k]=i/(s.length-1));};place("att",true);place("def",false);
allG.forEach(g=>g.both=(g.ratt+g.rdef)/2);place("both",true);
const third=v=>v>=2/3?2:v>=1/3?1:0,rated=(e,x)=>{const g=RG[e.team].find(g=>g.gw==x.gw&&g.op==x.op&&g.home==x.home);return third(e.element_type<3?g.rdef:g.ratt);};
const ov=cfg.override&&cfg.override.after==done?cfg.override:null;
const start=ov&&ov.start?ov.start:picks.picks.slice(0,11).map(p=>p.element);
sq.made=ov?ov.moves.length:0;
if(ov&&ov.cap){sq.cap=ov.cap;sq.vice=ov.vice;}
const gap=(a,b)=>a.length!=b.length;
// ---- checks against the official game: anything wrong stops the build
const E=Object.fromEntries(b.elements.map(e=>[e.id,e])),bad=[];
if(sq.ids.length!=15||new Set(sq.ids).size!=15)bad.push("squad is not 15 players");
if(start.length!=11||start.some(i=>!sq.ids.includes(i)))bad.push("starting eleven does not match squad");
const pc={1:2,2:5,3:5,4:3};for(const p in pc)if(sq.ids.filter(i=>E[i].element_type==p).length!=pc[p])bad.push("wrong number in position "+p);
const hist=R(`entry_${cfg.entry}_history`).current.at(-1);if(hist.event!=done)bad.push("history is behind");
let mism=0;for(const e of b.elements){const s=FL.sum(H[e.id]||[],r=>r[2]);if(s!=e.total_points)mism++;}
if(mism)bad.push(mism+" players' points do not add up");
if(bad.length){console.error("STOPPED:",bad);process.exit(1);}
const players=b.elements.filter(e=>e.can_select!==false&&e.status!="u").map(e=>{const t=tab[e.id],h=(H[e.id]||[]);const l=[];
 for(let g=done-4;g<=done;g++){const r=h.find(x=>x[0]==g);if(!r){l.push(null);continue;}const fx=m.FX[r[10]];l.push([g,r[1],r[2],r2(r[3]),r2(r[4]),fx?sn[fx.team_h==e.team?fx.team_a:fx.team_h]+(fx.team_h==e.team?" H":" A"):""]);}
 const pr=(e.price_change_projections||[])[0];
 return{id:e.id,n:e.web_name,f:e.first_name+" "+e.second_name,c:sn[e.team],tm:e.team,t:e.element_type,cost:e.now_cost,own:+e.selected_by_percent,pts:e.total_points,st:e.status,ch:e.chance_of_playing_next_round,news:e.news,na:e.news?e.news_added:null,yc:e.yellow_cards,rc:e.red_cards,wk:e.cost_change_event,...(e.penalties_order<3&&e.penalties_order||e.corners_and_indirect_freekicks_order<3&&e.corners_and_indirect_freekicks_order||e.direct_freekicks_order<3&&e.direct_freekicks_order?{sp:[e.penalties_order||0,e.corners_and_indirect_freekicks_order||0,e.direct_freekicks_order||0]}:{}),pp:pr?+pr.projected_percent:0,ps:(e.price_change_projections||[]).slice(0,3).map(x=>Math.round(+x.projected_percent)),min:Math.round(t.min),l,
 fx:t.fx.map(x=>[x.gw,sn[x.op],x.home?1:0,r2(x.xp),r2(x.score),r2(x.assist),r2(x.cs),r2(x.dc),rated(e,x)]),g:t.g.map(r2)};});
const out={read:new Date(fs.statSync(__dirname+"/raw/bootstrap-static.json").mtimeMs).toISOString(),gw,deadline:next.deadline_time,deadlines:b.events.filter(e=>e.id>=gw).map(e=>[e.id,e.deadline_time]),
 chips:R(`entry_${cfg.entry}_history`).chips.map(c=>c.name),pd:((b.game_config||{}).settings||{}).price_change_deadlines||[],chipEnd:(b.chips.find(c=>c.name=="freehit"&&c.stop_event>=gw)||{}).stop_event,
 run:Object.fromEntries(b.teams.map(t=>[t.short_name,RG[t.id].map(g=>[g.gw,sn[g.op],g.home?1:0,third(g.rboth),r2(g.rboth)])])),
 entry:cfg.entry,rank:hist.overall_rank,total:hist.total_points,sq,start,teams:Object.fromEntries(b.teams.map(t=>[t.short_name,t.name])),test:cfg.test,odds:outside?{cs:odds,gap:oddsGap,read:JSON.parse(fs.readFileSync(__dirname+'/outside/read.json')).read,p:JSON.parse(fs.readFileSync(__dirname+'/outside/scorers'+gw+'.json'))}:null,avoid:b.teams.filter(t=>(cfg.avoid||[]).includes(t.short_name)).map(t=>t.id),seed:{watch:cfg.watch||[],keep:cfg.keep||[]},players};
const NF=__dirname+"/outside/news"+gw+".json";if(fs.existsSync(NF))out.notes=JSON.parse(fs.readFileSync(NF));
out.flags=out.read;const SITE=require("path").join(__dirname,"..","data.json");fs.writeFileSync(SITE,JSON.stringify(out));
console.log("ok",players.length,"players",(fs.statSync(SITE).size/1024|0)+"KB","mismatched totals",mism,out.chipEnd,out.chips);
