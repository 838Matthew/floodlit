// Squad, prices and the three moves.
(function(root){const FL=root.FL||(root.FL=require("./engine.js").FL);const sum=FL.sum;
FL.squad=function(d){ // d: boot,picks,transfers,history,override
 const P=Object.fromEntries(d.boot.elements.map(e=>[e.id,e]));let ids=d.picks.picks.map(p=>p.element),cap=(d.picks.picks.find(p=>p.is_captain)||{}).element,vice=(d.picks.picks.find(p=>p.is_vice_captain)||{}).element;
 const gw=d.picks.entry_history.event;let bank=d.picks.entry_history.bank;
 const buy={};for(const t of [...d.transfers].sort((a,b)=>a.time<b.time?-1:1))buy[t.element_in]=t.element_in_cost;
 let ft=1;for(const h of d.history.current){if(h.event==1)continue;const chip=(d.history.chips||[]).find(c=>c.event==h.event&&/wildcard|freehit/.test(c.name));ft=chip?ft:Math.min(5,Math.max(0,ft-h.event_transfers)+1);} // free transfers ready for the next gameweek
 const o=d.override;if(o&&o.after==gw){for(const [a,b,cost] of o.moves){ids=ids.map(i=>i==a?b:i);buy[b]=cost;}bank=o.bank;ft-=o.moves.length;if(o.xi)ids=o.xi;}
 const sell=id=>{const e=P[id],b=buy[id]??(e.now_cost-e.cost_change_start);return e.now_cost>b?b+Math.floor((e.now_cost-b)/2):e.now_cost;};
 return{ids,cap,vice,bank,ft,gw:gw+1,sell:Object.fromEntries(ids.map(i=>[i,sell(i)]))};};
const FORM=[[3,4,3],[3,5,2],[4,4,2],[4,3,3],[4,5,1],[5,3,2],[5,4,1],[5,2,3]];
FL.xi=function(list){ // list: [{id,t,xp}] best legal eleven, captain doubled
 const by={1:[],2:[],3:[],4:[]};for(const p of list)by[p.t].push(p);for(const k in by)by[k].sort((a,b)=>b.xp-a.xp);
 let best=null;for(const [a,b,c] of FORM){if(by[2].length<a||by[3].length<b||by[4].length<c)continue;const x=[by[1][0],...by[2].slice(0,a),...by[3].slice(0,b),...by[4].slice(0,c)],s=sum(x,p=>p.xp);if(!best||s>best.s)best={s,x};}
 const cap=best.x.reduce((m,p)=>p.xp>m.xp?p:m);const bench=list.filter(p=>!best.x.includes(p)&&p.t>1).sort((a,b)=>b.xp-a.xp);
 return{total:best.s+cap.xp+(bench[0]?bench[0].xp*.25:0)+(bench[1]?bench[1].xp*.08:0),ids:best.x.map(p=>p.id),cap:cap.id,vice:best.x.filter(p=>p!=cap).reduce((m,p)=>p.xp>m.xp?p:m).id,bench:bench.map(p=>p.id)};};
FL.table=function(boot,fixtures,m,gw,n){ // projections for every player over the next n gameweeks
 const out={};for(const e of boot.elements){const fx=fixtures.filter(f=>f.event>=gw&&f.event<gw+n&&(f.team_h==e.team||f.team_a==e.team)).sort((a,b)=>a.event-b.event);
  const p=fx.map(f=>m.proj(e,f,FL.avail(e,f.event==gw)));const g=[];for(let i=0;i<n;i++)g.push(sum(p.filter(x=>x.gw==gw+i),x=>x.xp));out[e.id]={id:e.id,t:e.element_type,team:e.team,cost:e.now_cost,own:+e.selected_by_percent,fx:p,g,tot:sum(g,x=>x),min:p[0]?p[0].min:0};}return out;};
FL.moves=function(tab,sq,opt){ // opt: risk 0|1|2, hits 0|4|8, avoid [team ids], not [player ids], keep [player ids]
 const n=tab[sq.ids[0]].g.length,D=.9;
 const val=ids=>{let v=0;for(let i=0;i<n;i++)v+=D**i*FL.xi(ids.map(id=>({id,t:tab[id].t,xp:tab[id].g[i]}))).total;return v;};
 const base=val(sq.ids),minMin=[70,55,45][opt.risk],ROLL=sq.ft>=5?0:.9;
 const pool=Object.values(tab).filter(p=>!sq.ids.includes(p.id)&&!opt.avoid.includes(p.team)&&!opt.not.includes(p.id)&&p.min>=minMin);
 const bonus=p=>opt.risk==2?(p.own<10?1.2:0):opt.risk==0?(p.own>20?.6:0):0;
 const club=ids=>{const c={};for(const i of ids)c[tab[i].team]=(c[tab[i].team]||0)+1;return c;};
 const singles=[];
 for(const out of sq.ids)if(!(opt.keep||[]).includes(out))for(const p of pool)if(p.t==tab[out].t){singles.push({out:[out],in:[p.id],q:p.tot-tab[out].tot,cost:p.cost-sq.sell[out]});}
 const cost=k=>Math.max(0,k-sq.ft)*4,done=[];
 const add=(o,i)=>{const ids=sq.ids.map(x=>{const k=o.indexOf(x);return k<0?x:i[k]});if(Object.values(club(ids)).some(c=>c>3))return;const left=sq.bank+sum(o,x=>sq.sell[x])-sum(i,x=>tab[x].cost);if(left<0)return;const hit=cost(o.length);if(hit>opt.hits)return;
  const g=val(ids)-base;done.push({out:o,in:i,left,hit,gain:g,score:g-hit-ROLL*Math.min(o.length,sq.ft)+sum(i,x=>bonus(tab[x]))});};
 singles.filter(s=>s.cost<=sq.bank&&s.q>0).sort((a,b)=>b.q-a.q).slice(0,120).forEach(s=>add(s.out,s.in));
 // pairs: strong buys paired with anything that frees the money
 const best={};for(const s of [...singles].sort((a,b)=>b.q-a.q)){const k=s.out[0];(best[k]=best[k]||[]);const L=best[k];if(L.length<14||(s.cost<0&&L.filter(x=>x.cost<0).length<8))L.push(s);}
 const L=Object.values(best).flat();for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.out[0]==b.out[0]||a.in[0]==b.in[0]||a.q+b.q<1||a.cost+b.cost>sq.bank)continue;add([a.out[0],b.out[0]],[a.in[0],b.in[0]]);}
 done.sort((a,b)=>b.score-a.score);
 const pick=[],used=new Set();for(const m of done){if(m.score<-1.5&&pick.length)break;if(m.gain-m.hit<=0)continue;const key=m.in.reduce((x,y)=>tab[x].tot-0>tab[y].tot?x:y);if(m.in.some(i=>used.has(i))&&pick.length)continue;pick.push(m);m.in.forEach(i=>used.add(i));if(pick.length==3)break;}
 const hold={hold:true,out:[],in:[],gain:0,score:0,hit:0,left:sq.bank};
 const top=pick[0];return(top&&top.score>=1.5?[...pick.slice(0,1),hold,...pick.slice(1)]:[hold,...pick]).slice(0,3);};
// The best 15 money can buy for one week (k weeks from now), for the Free Hit. Pays for the eleven with a price on every pound,
// then swaps players one at a time until nothing improves.
FL.freehit=function(tab,k,budget,opt){
 const ok=Object.values(tab).filter(p=>p.g[k]>0&&!opt.avoid.includes(p.team)&&!opt.not.includes(p.id)&&p.min>=60&&!opt.out.includes(p.id)),by=t=>ok.filter(p=>p.t==t);
 const cheap={};for(const t of[1,2,3,4])cheap[t]=Object.values(tab).filter(p=>p.t==t&&!opt.avoid.includes(p.team)).sort((a,b)=>a.cost-b.cost||b.g[k]-a.g[k]).slice(0,12);
 const XI={1:1},need={1:2,2:5,3:5,4:3};let best=null;
 const full=(x)=>{ // add the cheapest legal bench
  const c={},ids=new Set(x.map(p=>p.id));for(const p of x)c[p.team]=(c[p.team]||0)+1;const B=[];
  for(const t of[1,2,3,4]){let n=need[t]-x.filter(p=>p.t==t).length;for(const p of cheap[t]){if(!n)break;if(ids.has(p.id)||(c[p.team]||0)>2)continue;ids.add(p.id);c[p.team]=(c[p.team]||0)+1;B.push(p);n--}if(n)return null}return B};
 const cost=L=>sum(L,p=>p.cost),worth=x=>sum(x,p=>p.g[k])+Math.max(...x.map(p=>p.g[k]));
 for(const [a,b,c] of FORM){const N={1:1,2:a,3:b,4:c};let lo=0,hi=.5,got=null;
  for(let it=0;it<18;it++){const L=(lo+hi)/2,x=[],t={},n={1:0,2:0,3:0,4:0};for(const p of [...ok].sort((q,r)=>(r.g[k]-L*r.cost)-(q.g[k]-L*q.cost))){if(n[p.t]>=N[p.t]||(t[p.team]||0)>2)continue;x.push(p);n[p.t]++;t[p.team]=(t[p.team]||0)+1;if(x.length==11)break}
   const B=x.length==11&&full(x);if(B&&cost(x)+cost(B)<=budget){hi=L;if(!got||worth(x)>worth(got))got=x}else lo=L}
  if(!got)continue;
  for(let again=true;again;){again=false;let top=worth(got),pick=null;for(let i=0;i<11;i++)for(const p of by(got[i].t)){if(got.includes(p))continue;const y=got.slice();y[i]=p;const w=worth(y);if(w<=top+1e-6||y.filter(q=>q.team==p.team).length>3)continue;const B=full(y);if(!B||cost(y)+cost(B)>budget)continue;top=w;pick=y}if(pick){got=pick;again=true}}
  if(!best||worth(got)>best.total)best={total:worth(got),x:got}}
 if(!best)return null;const x=best.x.sort((p,q)=>p.t-q.t||q.g[k]-p.g[k]),B=full(x);
 return{total:best.total,ids:x.map(p=>p.id),bench:B.map(p=>p.id),cap:x.reduce((m,p)=>p.g[k]>m.g[k]?p:m).id,left:budget-cost(x)-cost(B)}};
if(typeof module!="undefined")module.exports={FL};
})(typeof module!="undefined"?{}:window);
