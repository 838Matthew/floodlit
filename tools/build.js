// Reads the saved official files in raw/ and writes data.json. Only records, fixtures, official ratings and published odds: no estimates.
const fs=require("fs"),{FL}=require("./squad.js"),R=n=>JSON.parse(fs.readFileSync(__dirname+"/raw/"+n+".json"));
const b=R("bootstrap-static"),f=R("fixtures"),next=b.events.find(e=>e.is_next),gw=next.id,done=gw-1;
const H=FL.rows([...Array(done)].map((_,i)=>[i+1,R("live"+(i+1))])),FX=Object.fromEntries(f.map(x=>[x.id,x]));
const cfg=JSON.parse(fs.readFileSync(__dirname+"/team.json")),sn=Object.fromEntries(b.teams.map(t=>[t.id,t.short_name])),tid=Object.fromEntries(b.teams.map(t=>[t.short_name,t.id]));
// a Free Hit team lasts one week, so the week after it starts from the team before it
const fh=R(`entry_${cfg.entry}_history`).chips.some(c=>c.name=="freehit"&&c.event==done),from=fh?done-1:done,picks=R(`entry_${cfg.entry}_event_${from}_picks`);picks.entry_history.event=done;
const sq=FL.squad({boot:b,picks,transfers:R(`entry_${cfg.entry}_transfers`),history:R(`entry_${cfg.entry}_history`),override:cfg.override});
const ov=cfg.override&&cfg.override.after==done?cfg.override:null,start=ov&&ov.start?ov.start:picks.picks.slice(0,11).map(p=>p.element);sq.made=ov?ov.moves.length:0;if(ov&&ov.cap){sq.cap=ov.cap;sq.vice=ov.vice}
// published odds, exactly as each site printed them: outside/marketNN.txt is "club, Fantasy Football Pundit, TheFantasyTool"
const X=n=>fs.readFileSync(__dirname+"/outside/"+n,"utf8"),has=n=>fs.existsSync(__dirname+"/outside/"+n);
const odds=has("market"+gw+".txt")&&has("scorers"+gw+".json")?{cs:Object.fromEntries(X("market"+gw+".txt").trim().split("\n").map(l=>[l.slice(0,3),l.slice(4).trim().split(/\s+/).map(Number)])),p:JSON.parse(X("scorers"+gw+".json")),prices:has("prices"+gw+".json")?JSON.parse(X("prices"+gw+".json")):[],dated:JSON.parse(X("read.json")).dated,pricesRead:JSON.parse(X("read.json")).prices,read:JSON.parse(X("read.json")).read}:null;
// every club's results so far, at home and away: [played, scored, let in, clean sheets]
const clubs=Object.fromEntries(b.teams.map(t=>[t.short_name,{h:[0,0,0,0],a:[0,0,0,0]}]));
for(const x of f)if(x.finished&&x.event<=done)for(const [t,k,g,c] of[[x.team_h,"h",x.team_h_score,x.team_a_score],[x.team_a,"a",x.team_a_score,x.team_h_score]]){const r=clubs[sn[t]][k];r[0]++;r[1]+=g;r[2]+=c;if(!c)r[3]++}
// every club's next games: [gameweek, opponent, home, the official difficulty from 1 to 5]
const run=Object.fromEntries(b.teams.map(t=>[t.short_name,f.filter(x=>x.event>=gw&&x.event<gw+5&&(x.team_h==t.id||x.team_a==t.id)).sort((a,c)=>a.event-c.event||(a.kickoff_time<c.kickoff_time?-1:1)).map(x=>x.team_h==t.id?[x.event,sn[x.team_a],1,x.team_h_difficulty]:[x.event,sn[x.team_h],0,x.team_a_difficulty])]));
const r2=x=>Math.round(x*100)/100,opp=(e,ids)=>ids.map(i=>{const x=FX[i];return x?x.team_h==e.team?sn[x.team_a]+" H":x.team_a==e.team?sn[x.team_h]+" A":sn[x.team_h]+" v "+sn[x.team_a]:"?"}).join(", ");
const players=b.elements.filter(e=>e.can_select!==false&&e.status!="u").map(e=>{const pr=(e.price_change_projections||[]).slice(0,3).map(x=>Math.round(+x.projected_percent)),set=[e.penalties_order||0,e.corners_and_indirect_freekicks_order||0,e.direct_freekicks_order||0];
 return{id:e.id,n:e.web_name,f:e.first_name+" "+e.second_name,c:sn[e.team],tm:e.team,t:e.element_type,cost:e.now_cost,own:+e.selected_by_percent,pts:e.total_points,ppg:+e.points_per_game,st:e.status,ch:e.chance_of_playing_next_round,news:e.news,na:e.news?e.news_added:null,yc:e.yellow_cards,rc:e.red_cards,tin:e.transfers_in_event,out:e.transfers_out_event,...(set.some(x=>x&&x<3)?{sp:set}:{}),pp:pr[0]||0,ps:pr,
  tot:[e.minutes,e.goals_scored,e.assists,e.clean_sheets,r2(+e.expected_goals),r2(+e.expected_assists),e.bonus,e.starts],h:(H[e.id]||[]).map(r=>[r[0],opp(e,r[13]),...r.slice(1,8),r2(r[8]),r2(r[9]),...r.slice(10,13)])}});
const hist=R(`entry_${cfg.entry}_history`).current.at(-1);
const out={v:2,read:new Date(fs.statSync(__dirname+"/raw/bootstrap-static.json").mtimeMs).toISOString(),gw,deadline:next.deadline_time,deadlines:b.events.filter(e=>e.id>=gw).map(e=>[e.id,e.deadline_time]),
 chips:R(`entry_${cfg.entry}_history`).chips.map(c=>c.name),pd:((b.game_config||{}).settings||{}).price_change_deadlines||[],chipEnd:(b.chips.find(c=>c.name=="freehit"&&c.stop_event>=gw)||{}).stop_event,
 run,clubs,entry:cfg.entry,rank:hist.overall_rank,total:hist.total_points,sq,start,teams:Object.fromEntries(b.teams.map(t=>[t.short_name,t.name])),odds,avoid:(cfg.avoid||[]).map(c=>tid[c]),seed:{watch:cfg.watch||[]},players};
if(has("news"+gw+".json"))out.notes=JSON.parse(X("news"+gw+".json"));
out.flags=out.read;fs.writeFileSync(require("path").join(__dirname,"..","data.json"),JSON.stringify(out));
console.log("built",players.length,"players",(JSON.stringify(out).length/1024|0)+"KB");
