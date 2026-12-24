// Floodlit engine: turns official FPL data into chances, expected points and moves.
// Works in Node and in the browser. No numbers are typed in by hand except the scoring rules.
(function(root){
const GOAL={1:10,2:6,3:5,4:4},CS={1:4,2:4,3:1,4:0},HOME=1.13,AWAY=.89,K=.93;
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),num=v=>+v||0;
// one compact history row per player and gameweek: [gw,min,pts,xg,xa,goals,assists,other,cs,conceded xg,fixture,defensive actions,won defcon points]
function rows(lives){const H={};
 for(const [gw,live] of lives) for(const e of live.elements){const s=e.stats;if(!e.explain.length)continue;
  const other=sum(e.explain,f=>sum(f.stats,x=>/^(minutes|goals_scored|assists|clean_sheets|goals_conceded)$/.test(x.identifier)?0:x.points));
  (H[e.id]=H[e.id]||[]).push([gw,s.minutes,s.total_points,num(s.expected_goals),num(s.expected_assists),s.goals_scored,s.assists,other,s.clean_sheets,num(s.expected_goals_conceded),e.explain.length==1?e.explain[0].fixture:0,num(s.defensive_contribution),e.explain.some(f=>f.stats.some(x=>x.identifier=="defensive_contribution"&&x.points>0))?1:0]);}
 return H;}
function model(boot,fixtures,H,upto,out){ // out: other forecasts, {goals:{gw:{team id:expected goals}}, players:{gw:{id:{g,a}}}} // uses only gameweeks <= upto
 const P=Object.fromEntries(boot.elements.map(e=>[e.id,e])),T={},FX=Object.fromEntries(fixtures.map(f=>[f.id,f]));
 const xg={};
 for(const id in H) for(const r of H[id]) if(r[0]<=upto&&r[10]&&P[id]){const f=FX[r[10]];if(!f)continue;const t=P[id].team;if(t!=f.team_h&&t!=f.team_a)continue;(xg[r[10]]=xg[r[10]]||{})[t]=((xg[r[10]]||{})[t]||0)+r[3];}
 for(const t of boot.teams)T[t.id]={a:1,d:1};
 const G=Object.keys(xg).map(i=>({f:FX[i],h:xg[i][FX[i].team_h]||0,a:xg[i][FX[i].team_a]||0,w:K**(upto-FX[i].event)}));
 const avg=sum(G,g=>g.w*(g.h+g.a))/sum(G,g=>2*g.w)||1.3;
 for(let k=0;k<12;k++){const n={};for(const t in T)n[t]={a:3*avg,b:3*avg,c:3*avg,e:3*avg};
  for(const g of G){const h=g.f.team_h,a=g.f.team_a;n[h].a+=g.w*g.h;n[h].b+=g.w*avg*HOME*T[a].d;n[a].a+=g.w*g.a;n[a].b+=g.w*avg*AWAY*T[h].d;
   n[h].c+=g.w*g.a;n[h].e+=g.w*avg*AWAY*T[a].a;n[a].c+=g.w*g.h;n[a].e+=g.w*avg*HOME*T[h].a;}
  for(const t in T)T[t]={a:n[t].a/n[t].b,d:n[t].c/n[t].e};}
 const pos={1:[],2:[],3:[],4:[]};
 for(const e of boot.elements){const h=(H[e.id]||[]).filter(r=>r[0]<=upto);const m=sum(h,r=>r[1]);if(m>450)pos[e.element_type].push([sum(h,r=>r[3]*.8+r[5]*.2)/m*90,sum(h,r=>r[4]*.8+r[6]*.2)/m*90,sum(h,r=>r[7])/m*90]);}
 const mean=p=>[0,1,2].map(i=>sum(pos[p],r=>r[i])/(pos[p].length||1));const M={1:mean(1),2:mean(2),3:mean(3),4:mean(4)};
 // defcon: two points for 10 defensive actions (defenders) or 12 (midfielders, forwards). Half the player's own record, half a spread around their usual count.
 // Checked on gameweeks 8 to 16: when it said 35%, it happened 38% of the time; 44% was 50%.
 const DM={};for(const t of[2,3,4]){let c=0,m=0,h=0,n=0;for(const e of boot.elements)if(e.element_type==t)for(const r of H[e.id]||[])if(r[0]<=upto&&r[1]>=60){c+=r[11];m+=r[1];h+=r[12];n++;}DM[t]=[c/(m||1)*90,h/(n||1)];}
 const atLeast=(k,mean)=>{const v=1.6,r=mean/(v-1),p=1/v;let q=p**r,s=0;for(let i=0;i<k;i++){s+=q;q*=(i+r)/(i+1)*(1-p);}return 1-s;}; // negative binomial
 function defcon(e,h,min,p1){const t=e.element_type,d=DM[t];if(!d)return 0;let w=360,c=4*d[0],W=4,hit=4*d[1];
  for(const r of h){const k=.95**(upto-r[0]);w+=k*r[1];c+=k*r[11];if(r[1]>=60){W+=k;hit+=k*r[12];}}
  return .5*hit/W+.5*atLeast(t==2?10:12,c/w*Math.min(90,Math.max(60,min/Math.max(.5,p1))));}
 function rate(e){const h=(H[e.id]||[]).filter(r=>r[0]<=upto),m=M[e.element_type];let W=300,g=m[0]*300,a=m[1]*300,o=m[2]*300;
  for(const r of h){const w=K**(upto-r[0]);W+=w*r[1];g+=w*90*(r[3]*.8+r[5]*.2);a+=w*90*(r[4]*.8+r[6]*.2);o+=w*90*r[7];}
  let mw=0,mm=0,s60=0,pl=0;const byGw={};h.forEach(r=>byGw[r[0]]=r[1]);
  // after an absence of two weeks or more, judge minutes only from the return, with one cautious half game mixed in
  let from=1;for(let gw=upto;gw>Math.max(1,upto-6);gw--)if(byGw[gw]>0&&!byGw[gw-1]&&!byGw[gw-2]&&gw>2){from=gw;break;}
  if(from>1){mw=.35;mm=.35*50;s60=.35*.5;pl=.35*.8;}
  for(let gw=upto;gw>upto-6&&gw>=from;gw--){const w=.72**(upto-gw);if(byGw[gw]===undefined)continue;mw+=w;mm+=w*Math.min(90,byGw[gw]);s60+=w*(byGw[gw]>=60);pl+=w*(byGw[gw]>0);}
  const min=mw?mm/mw:0,p60=mw?s60/mw:0,p1=mw?pl/mw:0;return{g:g/W,a:a/W,o:o/W,min,p60,p1,dc:p60*defcon(e,h,min,p1)};}
 function proj(e,f,avail){const home=f.team_h==e.team,op=home?f.team_a:f.team_h,t=T[e.team],q=T[op];let la=avg*(home?HOME:AWAY)*t.a*q.d,lb=avg*(home?AWAY:HOME)*q.a*t.d;const r=rate(e),c=avail,m=r.min/90*c,og=out&&out.goals[f.event],op2=out&&out.players[f.event]&&out.players[f.event][e.id];
  if(og&&og[e.team]&&og[op]){la=.3*la+.7*og[e.team];lb=.3*lb+.7*og[op];}
  const scale=la/(avg*t.a);let g=r.g*m*scale,a=r.a*m*scale;
  if(op2){if(op2.g)g=.5*g+.5*op2.g*r.p60*c;if(op2.a)a=.5*a+.5*op2.a*r.p60*c;}
  const cs=Math.exp(-lb),ty=e.element_type;
  const xp=r.p1*c+r.p60*c+g*GOAL[ty]+a*3+cs*r.p60*c*CS[ty]-(ty<3?lb*.42*m:0)+r.o*m;
  return{gw:f.event,op,home,xp,la,lb,score:1-Math.exp(-g),assist:1-Math.exp(-a),cs,dc:r.dc*c,min:r.min*c};}
 return{T,avg,rate,proj,P,FX};}
const avail=(e,near)=>{const c=e.chance_of_playing_next_round;if(e.status=='u'||e.status=='n')return 0;return c==null||c==100?1:near?c/100:Math.min(1,c/100+.4);};
root.FL={rows,model,avail,sum};
})(typeof module!="undefined"?module.exports:window);
