// Bookmakers' prices to score and to assist, for every player they list, from The Odds API (the-odds-api.com).
// Needs a key in ODDS_KEY, kept as a repository secret and never written anywhere. Without one, the last copy stays.
// A read costs two credits a match, so about 20. At most three reads a gameweek keeps well inside the free 500 a month.
const API="https://api.the-odds-api.com/v4/sports/soccer_epl/",MK={player_goal_scorer_anytime:"g",player_assists:"a"},H=36e5;
const plain=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ø/gi,"o").replace(/ß/g,"ss").replace(/đ/gi,"d").replace(/ı/g,"i").replace(/ł/gi,"l").replace(/æ/gi,"ae").toLowerCase().replace(/[^a-z]+/g," ").trim();
// The clubs' names as bookmakers write them
const CLUB={ARS:/arsenal/,AVL:/villa/,BHA:/brighton/,BOU:/bournemouth/,BRE:/brentford/,CHE:/chelsea/,COV:/coventry/,CRY:/palace/,EVE:/everton/,FUL:/fulham/,HUL:/hull/,IPS:/ipswich/,LEE:/leeds/,LIV:/liverpool/,MCI:/manchester city|man city/,MUN:/manchester united|man utd|man united/,NEW:/newcastle/,NFO:/nottingham|forest/,SUN:/sunderland/,TOT:/tottenham|spurs/};
const clubOf=n=>Object.keys(CLUB).find(c=>CLUB[c].test(plain(n)));
// One name, one player: the full name first, then the name FPL uses, then every word of it. If two players fit, nobody gets the price.
function finder(L){const X=L.map(p=>({id:p.id,f:plain(p.f),n:plain(p.n),w:new Set((plain(p.f)+" "+plain(p.n)).split(" "))})),one=a=>a.length==1?a[0].id:null;
 return name=>{const q=plain(name),w=q.split(" ");for(const t of[x=>x.f==q,x=>x.n==q,x=>w.every(v=>x.w.has(v)),x=>w.length>1&&x.f.split(" ")[0]==w[0]&&x.w.has(w.at(-1))]){const m=X.filter(t);if(m.length)return one(m)}return null}}
// First read from a day before the deadline, then once more in the last four hours, and in the last hour and a half
const due=(was,gw,deadline,now)=>{const left=Date.parse(deadline)-now;if(left<=0||left>26*H)return false;if(!was||was.gw!=gw)return true;const then=Date.parse(deadline)-Date.parse(was.read);return left<1.5*H?then>1.5*H:left<4*H?then>4*H:false};
async function json(u){const r=await fetch(u,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error("HTTP "+r.status);return r.json()}
async function books(was,d,{key=process.env.ODDS_KEY,now=Date.now(),read=json}={}){
 const keep=was&&was.gw>=d.gw?was:null;if(!key||!due(keep,d.gw,d.deadline,now))return keep;
 try{const games=Object.entries(d.run).flatMap(([c,F])=>F.filter(f=>f[0]==d.gw&&f[2]).map(f=>[c,f[1]])),ev=await read(`${API}events?apiKey=${key}`),p={},miss=[];let got=0;
  for(const [h,a] of games){const e=ev.filter(x=>clubOf(x.home_team)==h&&clubOf(x.away_team)==a).sort((x,y)=>x.commence_time<y.commence_time?-1:1)[0];if(!e)continue;
   const o=await read(`${API}events/${e.id}/odds?apiKey=${key}&regions=us&markets=${Object.keys(MK).join()}&oddsFormat=decimal`).catch(()=>null);if(!o)continue;got++;
   const find=finder(d.players.filter(x=>x.c==h||x.c==a));
   for(const b of o.bookmakers||[])for(const m of b.markets||[]){const k=MK[m.key];if(!k)continue;for(const x of m.outcomes||[]){
    if(!x.description||!(x.price>1)||(k=="g"?x.name!="Yes":x.name!="Over"||x.point!=.5))continue;
    const i=find(x.description);if(!i){if(!miss.includes(x.description))miss.push(x.description);continue}
    const L=((p[i]??={})[k]??=[]);if(!L.some(y=>y[0]==b.title))L.push([b.title,Math.round(x.price*100)/100])}}}
  if(!Object.keys(p).length)throw Error("no prices printed yet");
  // the bookmaker with the most players comes first for everyone, so figures compare like with like
  const n={};for(const v of Object.values(p))for(const L of Object.values(v))for(const [t] of L)n[t]=(n[t]||0)+1;for(const v of Object.values(p))for(const L of Object.values(v))L.sort((x,y)=>n[y[0]]-n[x[0]]||(x[0]<y[0]?-1:1));
  console.log("prices for",Object.keys(p).length,"players in",got,"of",games.length,"matches; not matched:",miss.join(", ")||"none");
  return{gw:d.gw,read:new Date(now).toISOString(),got,of:games.length,p}}
 // the address holds the key, so only the reason is ever written down
 catch(e){console.log("no bookmakers' prices this time:",/^HTTP \d+$|^no prices/.test(e.message)?e.message:"could not connect");return keep}}
module.exports={books,due,finder};
