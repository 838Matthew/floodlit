// Reads the official game, then rebuilds data.json. Runs by itself on GitHub (see .github/workflows/refresh.yml).
// Between gameweeks: a full rebuild. While a gameweek is being played: only prices, injuries, cards and ownership move,
// because half a gameweek of minutes and points would spoil the estimates.
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process");
const RAW=__dirname+"/raw/",OUT=path.join(__dirname,"..","data.json"),API="https://fantasy.premierleague.com/api/",id=JSON.parse(fs.readFileSync(__dirname+"/team.json")).entry;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(p,name){let err;for(let k=0;k<4;k++){try{const r=await fetch(API+p,{headers:{"User-Agent":"Mozilla/5.0"},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error("HTTP "+r.status);const j=await r.json();if(name)fs.writeFileSync(RAW+name+".json",JSON.stringify(j));return j}catch(e){err=e;await wait(3000*(k+1))}}throw Error(p+": "+err.message)}
(async()=>{fs.mkdirSync(RAW,{recursive:true});const b=await get("bootstrap-static/","bootstrap-static");if(!b.elements||b.elements.length<300)throw Error("the player list looks wrong");
 const next=b.events.find(e=>e.is_next),last=next&&b.events.find(e=>e.id==next.id-1);
 if(!next||!last||!last.finished||!last.data_checked){const d=JSON.parse(fs.readFileSync(OUT)),E=Object.fromEntries(b.elements.map(e=>[e.id,e]));
  for(const p of d.players){const e=E[p.id];if(!e)continue;const pr=(e.price_change_projections||[]).slice(0,3).map(x=>Math.round(+x.projected_percent));Object.assign(p,{cost:e.now_cost,own:+e.selected_by_percent,st:e.status,ch:e.chance_of_playing_next_round,news:e.news,na:e.news?e.news_added:null,yc:e.yellow_cards,rc:e.red_cards,pp:pr[0]||0,ps:pr})}
  d.flags=new Date().toISOString();d.pd=((b.game_config||{}).settings||{}).price_change_deadlines||[];fs.writeFileSync(OUT,JSON.stringify(d));return console.log("gameweek in play: prices, injuries and cards updated")}
 const done=last.id;await get("fixtures/","fixtures");await get(`entry/${id}/history/`,`entry_${id}_history`);await get(`entry/${id}/transfers/`,`entry_${id}_transfers`);
 for(const g of[done-1,done])await get(`entry/${id}/event/${g}/picks/`,`entry_${id}_event_${g}_picks`);
 for(let g=1;g<=done;g++){await get(`event/${g}/live/`,"live"+g);await wait(250)}
 console.log(execFileSync(process.execPath,[__dirname+"/build.js"],{encoding:"utf8"}))})().catch(e=>{console.error("STOPPED, the old numbers stay:",e.message);process.exit(1)});
