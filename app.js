// Floodlit. One ground, one team, one figure at a time. Everything else is one touch deeper, and every figure says where it came from.
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"),view=$("#view");
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),m1=v=>"£"+(v/10).toFixed(1)+"m",f1=v=>(Math.round(v*10)/10).toFixed(1),big=n=>n.toLocaleString("en-GB"),POS={1:"Goalkeeper",2:"Defender",3:"Midfielder",4:"Forward"};
const words=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a.at(-1),plural=(n,w)=>`${big(n)} ${w}${n==1?"":"s"}`;
let D,P,OFF=null,LOG=[],db=null,ask=null;
const WEB=!!$("link[rel=manifest]"),calm=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;

// ---------- what is remembered: the transfer told to the app, and the watchlist
const S={made:null,watch:{}},LS="floodlit.v1";let known=false;
try{const x=localStorage.getItem(LS);known=!!x;const o=JSON.parse(x||"{}");S.made=o.made||null;S.watch=o.watch||{}}catch{}
const local=()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch{}};
async function save(path,val){local();if(!db)return;try{const d=db.doc(path);val===null?await d.delete():await d.set(val)}catch{toast("Saved on this phone only")}}
async function connect(){
 window.claude?.use?.("sample").then(async x=>{if(x&&(await x.limits()).webSearch){ask=x;if(here=="fitness")draw(true)}}).catch(()=>{});
 try{db=await window.claude?.use?.("db")||null}catch{db=null}if(!db)return;
 db.collection("watch").onSnapshot(s=>{if(s.metadata?.fromCache&&!s.docs.length)return;S.watch=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));changed()},()=>{});
 db.doc("prefs/made").onSnapshot(s=>{S.made=s.exists?s.data():null;if(OFF)applyMade();changed()},()=>{});
}
let ct;const changed=()=>{local();clearTimeout(ct);ct=setTimeout(()=>{if(D&&document.activeElement?.id!="find")draw(true)},120)};
const toast=t=>{const e=$("#toast");e.textContent=t;e.classList.add("on");clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove("on"),2400)};

// ---------- reading the record. A game: [gameweek, opponent, minutes, points, goals, assists, clean sheet, defcon, defensive actions, xG, xA, bonus, let in, started]
const M=2,PT=3,G=4,A=5,CS=6,DC=7,XG=9,XA=10,BN=11;
const lastN=(p,n=5)=>p.h.filter(r=>r[0]>D.done-n),last=(p,i,n)=>sum(lastN(p,n),r=>r[i]),played=p=>p.h.filter(r=>r[M]>0);
const inG=(p,i)=>{const L=i==CS?p.h.filter(r=>r[M]>=60):played(p);return[L.filter(r=>r[i]>0).length,L.length]},frac=(p,i)=>inG(p,i).join(" of ");
const mine=id=>D.sq.ids.includes(+id),kit=p=>p.t==1?"gk":p.c.toLowerCase(),shirt=p=>`<img src="s/${kit(p)}.webp" alt="">`;
const SHORT={AVL:"Villa",CRY:"Palace",COV:"Coventry",HUL:"Hull",IPS:"Ipswich",NFO:"Forest"},club=c=>SHORT[c]||D.teams[c],fx=f=>club(f[1])+(f[2]?" home":" away"),hard=f=>f[3]<3?"good":f[3]>3?"hard":"mid";
const doubt=p=>p.st!="a"||(p.ch!=null&&p.ch<100),byFlag=(a,b)=>(a.ch??0)-(b.ch??0)||b.own-a.own,flagW=p=>p.st=="s"?"Banned":p.ch?p.ch+"%":"Out",flagC=p=>p.ch>=75?"yel":p.ch?"amb":"red",flag=p=>doubt(p)?`<em class="fl ${flagC(p)}">${flagW(p)}</em>`:"";
const reason=p=>{const [a,b]=(p.news||"Fitness doubt").split(" - ");return esc(a)+(b&&!/chance of playing/.test(b)?`. ${esc(b)}`:"")};
const limit=()=>D.gw<=19?[5,1,19]:D.gw<=32?[10,2,32]:[15,3,38],near=p=>p.yc==limit()[0]-1;

// ---------- where figures come from
const PUN="https://www.fantasyfootballpundit.com/premier-league-",URL={g:PUN+"goalscorer-assist-odds/",a:PUN+"goalscorer-assist-odds/",cs:PUN+"clean-sheet-odds/",api:"https://the-odds-api.com/sports/epl-odds.html",fpl:"https://fantasy.premierleague.com/statistics",fix:"https://fantasy.premierleague.com/fixtures"};
const out=(u,t,c="")=>`<a class="lk ${c}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
const oddsOn=()=>D.odds&&D.oddsGw==nowGw()[0],pub=(p,k)=>oddsOn()?D.odds.p.find(x=>x[0]==p.id&&x[1]==k)?.[2]:null,book=(p,k)=>oddsOn()?(D.odds.prices||[]).find(x=>x.id==p.id&&x.k==k):null,csO=p=>oddsOn()&&p.t<4?D.odds.cs[p.c]?.[0]:null,pct=v=>Math.round(v*1000)/10+"%";
// every player the bookmakers price: [bookmaker, decimal price], the one that prices most players first
const booksOn=()=>D.books&&D.books.gw==nowGw()[0],bet=(p,k)=>booksOn()?D.books.p[p.id]?.[k]||null:null,odd=x=>100/x,pr=x=>Math.round(odd(x)*10)/10+"%";
const chance=(p,k)=>{const b=bet(p,k);if(b)return{v:odd(b[0][1]),t:pr(b[0][1]),s:b[0][0],u:"#sources"};if(booksOn())return null;const x=pub(p,k);return x==null?null:{v:x*100,t:pct(x),s:"Pundit",u:URL.g}};
const implied=t=>{if(/%$/.test(t))return parseFloat(t);const m=t.match(/^(\d+)\/(\d+)$/);if(m)return 100*m[2]/(+m[1]+ +m[2]);const a=+t;return a>0?1e4/(a+100):100*-a/(100-a)};
const priced=b=>Math.round(implied(b.p))+"%"+(/%$/.test(b.p)?"":` <small>${esc(b.p)}</small>`);
const NOTE=id=>D.notes&&D.notes.gw==nowGw()[0]?D.notes.items.find(x=>x.id==id):null;

// ---------- time
const uk={timeZone:"Europe/London"},hm=iso=>new Date(iso).toLocaleTimeString("en-GB",{...uk,hour:"2-digit",minute:"2-digit"});
const dayW=iso=>{const d=x=>new Date(x).toLocaleDateString("en-CA",uk),n=Date.now();return d(iso)==d(n)?"Today":d(iso)==d(n+864e5)?"Tomorrow":d(iso)==d(n-864e5)?"Yesterday":new Date(iso).toLocaleDateString("en-GB",{...uk,weekday:Math.abs(new Date(iso)-n)<5184e5?"long":"short",...(Math.abs(new Date(iso)-n)<5184e5?{}:{day:"numeric",month:"short"})})},at=iso=>`${dayW(iso)}, ${hm(iso)}`;
const lo=iso=>at(iso).replace(/^(Today|Tomorrow|Yesterday)/,x=>x.toLowerCase()),nowGw=()=>D.deadlines.find(d=>new Date(d[1])>Date.now())||D.deadlines.at(-1),read=()=>D.flags||D.read;

// ---------- while a gameweek is being played
const isLive=()=>!!(D.past&&D.live&&D.live.gw==D.past),game=p=>D.live.fx.find(f=>f[0]==p.c||f[1]==p.c),lp=id=>D.live.p[id]||[0,0],mult=id=>(D.live.picks.find(x=>x[0]==id)||[0,1])[1],liveTotal=()=>sum(D.live.picks,x=>lp(x[0])[0]*x[1])-D.live.hits;
const under=p=>{if(isLive()){const f=game(p);return!f?"No game":f[3]==0?at(f[2]):plural(lp(p.id)[0]*Math.max(1,mult(p.id)),"point")+(f[3]==1?", on now":"")}return p.fx[0]?fx(p.fx[0]):"No game"};

// ---------- the figures you can compare. [name, value to rank by, how it is shown, who prints it, link]
const FPL=["FPL",URL.fpl],nul=()=>null;
const FIG={
 "This week":{score:["Chance to score",p=>chance(p,"g")?.v,p=>chance(p,"g").t,"Pundit",URL.g],assist:["Chance to assist",p=>chance(p,"a")?.v,p=>chance(p,"a").t,"Pundit",URL.a],clean:["Chance of a clean sheet",p=>csO(p),p=>csO(p)+"%","Pundit",URL.cs],book:["Bookmakers, to score",p=>{const b=book(p,"g");return b?implied(b.p):null},p=>Math.round(implied(book(p,"g").p))+"%","Each links to its page",null],fixtures:["Fixtures",nul]},
 "Points":{last:["Points, last five",p=>last(p,PT),p=>last(p,PT),...FPL],pts:["Points this season",p=>p.pts,p=>p.pts,...FPL],ppg:["Points a game",p=>p.ppg,p=>f1(p.ppg),...FPL],val:["Points for each £1m",p=>p.pts/p.cost*10,p=>f1(p.pts/p.cost*10),...FPL],min:["Minutes, last five",p=>last(p,M),p=>last(p,M),...FPL]},
 "Going forward":{goals:["Goals",p=>p.tot[1],p=>p.tot[1],...FPL],assists:["Assists",p=>p.tot[2],p=>p.tot[2],...FPL],xg:["Expected goals, last five",p=>last(p,XG),p=>last(p,XG).toFixed(1),...FPL],xa:["Expected assists, last five",p=>last(p,XA),p=>last(p,XA).toFixed(1),...FPL]},
 "At the back":{sheets:["Clean sheets",p=>p.t<4?inG(p,CS)[0]:null,p=>inG(p,CS)[0],...FPL],defcon:["Games with defcon points",p=>p.t>1?inG(p,DC)[0]:null,p=>inG(p,DC)[0],...FPL]},
 "Market and cards":{price:["Price",p=>p.cost,p=>m1(p.cost),...FPL],bought:["Bought this week",p=>p.tin,p=>big(p.tin),...FPL],owned:["Owned by",p=>p.own,p=>p.own+"%",...FPL],yellow:["Yellow cards",p=>p.yc,p=>p.yc,...FPL]}
},ALL=Object.assign({},...Object.values(FIG)),WHO={team:"Your team",watch:"Your watchlist",0:"Everyone",1:"Goalkeepers",2:"Defenders",3:"Midfielders",4:"Forwards"};

// ---------- small parts
const chev='<svg class="ch" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6"/></svg>';
const row=(t,v,h,c="")=>`<${h?`a href="${h}"`:"div"} class="rw ${c}"><b>${t}</b><span>${v??""}</span>${h?chev:""}</${h?"a":"div"}>`;
const man=(p,v,h)=>`<a class="rw man" href="${h||"#p-"+p.id}">${shirt(p)}<b>${esc(p.n)} ${flag(p)}</b><span>${v??""}</span></a>`;
const fold=(t,v,body,open)=>`<details class="fold"${open?" open":""}><summary class="rw"><b>${t}</b><span>${v}</span>${chev}</summary><div class="fb">${body}</div></details>`;
const head=(t,s,b="more")=>`<header class="hd"><a class="bk" href="#${b}" data-back aria-label="Back">${chev}</a><h1>${t}</h1>${s?`<p>${s}</p>`:""}</header>`;
const kv=L=>`<dl>${L.filter(Boolean).map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
const pick=(id,val,opts,big)=>`<label class="pk ${big?"big":""}"><span>${opts.flatMap(o=>o[1]).find(o=>o[0]==val)?.[1]??""}</span>${chev}<select id="${id}" aria-label="${big?"Figure":"Players"}">${opts.map(([g,L])=>(g?`<optgroup label="${g}">`:"")+L.map(([k,t])=>`<option value="${k}"${k==val?" selected":""}>${esc(t)}</option>`).join("")+(g?"</optgroup>":"")).join("")}</select></label>`;
const cells=(F,n=5)=>{const g0=nowGw()[0];return Array.from({length:n},(_,k)=>{const f=F.filter(x=>x[0]==g0+k);return f.length?`<i class="${hard(f[0])}">${f.map(x=>x[1]).join(" ")}<small>${f[0][2]?"home":"away"}</small></i>`:'<i class="no">–</i>'}).join("")};
const key='<p class="key"><i class="good"></i>Good<i class="mid"></i>Average<i class="hard"></i>Hard'+out(URL.fix,"FPL rating")+"</p>";

// ---------- 1. your team, on the pitch
let bench=false;
function team(){
 const [g,iso]=nowGw(),live=isLive(),st=D.start.map(i=>P[i]),b=D.sq.ids.filter(i=>!D.start.includes(i)).map(i=>P[i]).sort((a,c)=>(a.t==1)-(c.t==1)),bf=b.filter(doubt).length;
 const one=p=>`<a class="pl" href="#p-${p.id}" data-id="${p.id}"><span class="sh">${shirt(p)}${p.id==D.sq.cap?"<u>C</u>":p.id==D.sq.vice?"<u>V</u>":""}${flag(p)}</span><b>${esc(p.n)}</b><small>${under(p)}</small></a>`;
 return`<div class="home${bench?" bn":""}"><header class="sky">${live?`<h1>${big(liveTotal())} points</h1><p>Gameweek ${D.past}, average ${D.live.avg||"not in yet"}</p>`:`<h1>${at(iso)}</h1><p>Gameweek ${g}</p>`}</header>
 <div class="xi">${[4,3,2,1].map(t=>`<div>${st.filter(p=>p.t==t).map(one).join("")}</div>`).join("")}</div>
 <div class="subs"${bench?"":" inert"}>${b.map(one).join("")}</div>
 <nav class="dock" aria-label="Main"><button data-bench aria-expanded="${bench}">Bench${bf?`<i class="dot" aria-label="${plural(bf,"flag")}"></i>`:""}</button><a href="#compare">Compare</a><a href="#more">More</a></nav></div>`;
}

// ---------- 2. one player: the lights turn, and three facts
function facts(p){const F=[],n=(v,t,s,u)=>F.push([v,t,s,u]);
 if(isLive()&&D.live.p[p.id]){const f=game(p);if(f&&f[3])n(lp(p.id)[0],`points, ${lp(p.id)[1]} minutes`,"FPL",URL.fpl)}
 const g=chance(p,"g"),a=chance(p,"a"),b=book(p,"g"),c=csO(p);
 if(p.t<3&&c!=null)n(c+"%","chance of a clean sheet","Pundit",URL.cs);
 else if(g!=null)n(g.t,"chance to score",esc(g.s),g.u);
 else if(a!=null)n(a.t,"chance to assist",esc(a.s),a.u);
 else if(b)n(Math.round(implied(b.p))+"%",/%$/.test(b.p)?"chance to score":`to score, priced ${esc(b.p)}`,b.by.startsWith("Median")?"MyFPL":esc(b.by),b.u);
 else n(p.tot[1]+p.tot[2],"goals and assists","FPL",URL.fpl);
 const k=p.t<3?CS:G;n(frac(p,k),p.t<3?"games with a clean sheet":"games with a goal","FPL",URL.fpl);
 n(last(p,PT),"points in the last five","FPL",URL.fpl);return F.slice(0,3)}
function player(p){const f=p.fx[0];
 return`<div class="one" data-pid="${p.id}"><a class="bk" href="#team" data-back aria-label="Back">${chev}</a><img class="hero" src="img/${kit(p)}.webp" alt="${esc(D.teams[p.c])} shirt">
 <div class="facts"><h1>${esc(p.n)}</h1><p class="m">${f?(isLive()?"Next, ":"")+fx(f):"No game"}</p>${doubt(p)?`<p class="alert">${flag(p)} ${reason(p)}</p>`:""}
 ${facts(p).map(([v,t,s,u])=>`<div class="ft"><b>${v}</b><span>${t}</span>${out(u,s)}</div>`).join("")}
 <a class="btn" href="#all-${p.id}">Everything on ${esc(p.n)}${chev}</a></div></div>`}
const ring=()=>[...D.start,...D.sq.ids.filter(i=>!D.start.includes(i))];

// ---------- 3. everything on one player, each line already answering its question
const night=k=>{const t=(D.pd||[])[k];if(!t)return["at the next change","in two changes","in three changes"][k];const d=new Date(Date.parse(t)-6e4),n=new Date();return d.toDateString()==n.toDateString()?"tonight":d.toLocaleDateString("en-GB",{weekday:"long",timeZone:"UTC"})+" night"};
const move=p=>{const s=p.ps||[0],k=s.findIndex(v=>Math.abs(v)>=100),v=s[0]||0;return k>=0?`${s[k]>0?"Rises":"Falls"} ${night(k)}`:Math.abs(v)<25?"Steady":`${Math.abs(Math.round(v))}% towards a ${v>0?"rise":"fall"}`},due=p=>(p.ps||[]).some(v=>Math.abs(v)>=100);
function bars(p){const L=p.h.slice(-19),mx=Math.max(8,...L.map(r=>r[PT]));return`<div class="bars" style="--n:${L.length}">${L.map(r=>`<i style="--v:${Math.max(0,r[PT])/mx}"><s>${r[PT]}</s></i>`).join("")}</div><p class="ax"><span>Gameweek ${L[0]?.[0]??""}</span><span>Gameweek ${L.at(-1)?.[0]??""}</span></p>`}
function games(p){const d=p.t>1,C=[["Min",M],["Pts",PT],...(d?[["Goals",G],["Assists",A]]:[["Let in",12],["Bonus",BN]])];return`<table><thead><tr><th></th>${C.map(c=>`<th>${c[0]}</th>`).join("")}</tr></thead><tbody>${[...p.h].reverse().map(r=>{const [c,h]=r[1].split(" ");return`<tr><th><small>${r[0]}</small> ${D.teams[c]?esc(club(c)):esc(r[1])} ${h=="H"?"home":h=="A"?"away":""}</th>${C.map(([,i])=>`<td>${r[i]}</td>`).join("")}</tr>`}).join("")}</tbody></table>`}
function everything(p){const t=p.tot,f=p.fx[0],r=f&&D.clubs[f[1]][f[2]?"a":"h"],n=NOTE(p.id),src=n&&D.notes.src[n.from||0],b=book(p,"g"),b2=book(p,"a"),own=mine(p.id),[ym,yb,yg]=limit();
 const od=[...[["g","To score"],["a","To assist"]].flatMap(([k,t])=>(bet(p,k)||[]).map(([s,x])=>[t,`${pr(x)} <small>${x.toFixed(2)}</small> ${esc(s)}`])),pub(p,"g")!=null&&["To score",pct(pub(p,"g"))+" "+out(URL.g,"Pundit")],b&&["To score",priced(b)+" "+out(b.u,esc(b.by.startsWith("Median")?"MyFPL median":b.by))],pub(p,"a")!=null&&["To assist",pct(pub(p,"a"))+" "+out(URL.a,"Pundit")],b2&&["To assist",priced(b2)+" "+out(b2.u,esc(b2.by))],csO(p)!=null&&["Clean sheet",csO(p)+"% "+out(URL.cs,"Pundit")]].filter(Boolean);
 const sp=(p.sp||[]).map((x,i)=>x==1||x==2?[["Penalties","Corners","Free kicks"][i],x==1?"First choice":"Second choice"]:null).filter(Boolean);
 return`<header class="hd who"><a class="bk" href="#p-${p.id}" data-back aria-label="Back">${chev}</a>${shirt(p)}<h1>${esc(p.n)}</h1><p>${esc(D.teams[p.c])} ${POS[p.t].toLowerCase()}</p></header><section>
 ${fold("Every game",plural(p.pts,"point"),(p.h.length?bars(p)+games(p):"<p>Not played yet.</p>"),true)}
 ${fold("Goals and assists",`${plural(t[1],"goal")}, ${plural(t[2],"assist")}`,kv([["Scored in",frac(p,G)+" games"],["Assisted in",frac(p,A)+" games"],["Expected goals",f1(t[4])],["Expected assists",f1(t[5])],["Bonus points",t[6]],...sp]))}
 ${p.t<4||inG(p,DC)[0]?fold("Defending",p.t<4?plural(t[3],"clean sheet"):frac(p,DC)+" with defcon",kv([p.t<4&&["Clean sheet in",frac(p,CS)+" games"],p.t>1&&["Defcon points in",frac(p,DC)+" games"]])):""}
 ${fold("Odds",!oddsOn()?"Not read yet":od.length?od[0][0]+" "+od[0][1].split(" ")[0]:"None printed",od.length?kv(od)+`<p>${bet(p,"g")||bet(p,"a")?`Bookmakers’ prices read ${lo(D.books.read)}, the linked pages ${lo(D.odds.read)}`:`Read ${lo(D.odds.read)}`}. If ${esc(p.n)} starts.</p>`:`<p>${booksOn()?"No bookmaker we read has priced this player.":oddsOn()?"The free sites print only their ten likeliest names.":"Odds are read the day before each deadline."}</p>`)}
 ${fold("Next games",f?fx(f):"None",`<div class="fx">${cells(p.fx)}</div>${key}${r?`<p>${esc(D.teams[f[1]])} have let in ${r[2]} and scored ${r[1]} in ${r[0]} ${f[2]?"away":"home"} games.</p>`:""}`)}
 ${fold("Price",m1(p.cost),kv([own&&["You would sell for",m1(D.sq.sell[p.id]??p.cost)],["FPL’s projection",move(p)],["Owned by",p.own+"%"],["Bought this week",big(p.tin)],["Sold this week",big(p.out)]]))}
 ${fold("Fitness and cards",doubt(p)?flagW(p):near(p)?"One yellow from a ban":"Available",kv([["Fitness",doubt(p)?reason(p):"No flag"],p.na&&doubt(p)&&["Reported",at(p.na)],["Yellow cards",p.yc],p.rc&&["Red cards",p.rc],p.yc<ym&&["Ban at",`${ym} yellows by Gameweek ${yg}`]])+`<p>${out(`https://news.google.com/search?q=${encodeURIComponent(`"${p.f}" ${D.teams[p.c]} when:7d`)}&hl=en-GB&gl=GB&ceid=GB:en`,"Search this week’s news")}</p>`)}
 ${n?fold("Quotes",esc(n.who),n.q.map(q=>`<blockquote>“${esc(q)}”</blockquote>`).join("")+`<p>${esc(n.who)}. ${out(src[1],esc(src[0]))}</p>`):""}
 <a class="rw" href="#vs-${p.id}"><b>Compare with</b><span>Anyone</span>${chev}</a>
 ${own?"":`<button class="btn" data-watch="${p.id}">${S.watch[p.id]?"Remove from watchlist":"Add to watchlist"}</button>`}
 <p class="fine">Records, prices and fixtures: ${out(URL.fpl,"FPL")}. Checked ${lo(read())}.</p></section>`}

// ---------- 4. compare: one figure, everyone ranked by it
let by="last",who="team",show=20;try{const c=JSON.parse(sessionStorage.getItem("floodlit.cmp")||"0");if(c&&ALL[c[0]]&&WHO[c[1]])[by,who]=c}catch{}
const pool=()=>who=="team"?ring().map(i=>P[i]):who=="watch"?Object.keys(S.watch).map(i=>P[i]).filter(Boolean):D.players.filter(p=>who=="0"||p.t==who);
function ranked(){const f=ALL[by],L=pool(),small=who=="team"||who=="watch";
 if(!L.length)return`<p>Your watchlist is empty. Find a player under More, then add them.</p>`;
 if(by=="fixtures"){const g0=nowGw()[0],v=p=>{const F=p.fx.filter(x=>x[0]<g0+5);return F.length?sum(F,x=>x[3])/F.length:9},R=[...L].sort((a,b)=>v(a)-v(b)||b.pts-a.pts);return`<div class="fr hdr"><b></b>${[0,1,2,3,4].map(k=>`<i>${g0+k}</i>`).join("")}</div>${R.slice(0,small?99:show).map(p=>`<a class="fr" href="#p-${p.id}"><b>${esc(p.n)}</b>${cells(p.fx)}</a>`).join("")}${!small&&R.length>show?'<button class="btn" data-show>Show more</button>':""}${key}`}
 const R=L.map(p=>[p,f[1](p)]).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]||b[0].pts-a[0].pts),no=L.filter(p=>f[1](p)==null),mx=Math.max(...R.map(x=>x[1]),.0001),wide=R.some(x=>String(f[2](x[0])).length>5);
 return(R.length?`<div class="ck${wide?" wide":""}">${R.slice(0,small?99:show).map(([p,v],i)=>`<a class="cr" href="#p-${p.id}" style="--i:${Math.min(i,16)}">${shirt(p)}<b>${esc(p.n)}</b><span><i style="--v:${Math.max(0,v)/mx}"></i></span><strong>${f[2](p)}</strong></a>`).join("")}</div>`:`<p>${oddsOn()?"None of these players are printed.":"Odds are read the day before each deadline."}</p>`)
 +(!small&&R.length>show?'<button class="btn" data-show>Show more</button>':"")
 +(R.length&&no.length?by=="book"?'<p class="fine">No price found for the others.</p>':by=="score"||by=="assist"?booksOn()?`<p class="fine">No price: ${small?no.map(p=>esc(p.n)).join(", "):no.length+" players"}.</p>`:'<p class="fine">Pundit prints only its ten likeliest, so nobody else has a figure.</p>':"":"")
 +(booksOn()&&(by=="score"||by=="assist")?`<p class="fine">${esc([...new Set(R.map(([p])=>chance(p,by=="score"?"g":"a").s))].join(", "))} prices, read ${lo(D.books.read)}. Touch a player for every bookmaker.</p>`:`<p class="fine">${f[4]?`From ${out(f[4],f[3])}`:R.slice(0,12).map(([p])=>out(book(p,"g").u,esc(p.n))).join(" ")}${/Pundit|links/.test(f[3])&&D.odds?`, read ${lo(by=="book"&&D.odds.pricesRead||D.odds.read)}`:`, checked ${lo(read())}`}.</p>`)}
const compare=()=>`<header class="hd cmp"><a class="bk" href="#team" data-back aria-label="Back">${chev}</a><div>${pick("by",by,Object.entries(FIG).map(([g,o])=>[g,Object.entries(o).map(([k,x])=>[k,x[0]])]),1)}${pick("who",who,[["",Object.entries(WHO).sort((a,b)=>(/^\d/.test(a[0]))-(/^\d/.test(b[0])))]])}</div></header><section id="rank">${ranked()}</section>`;
// two players side by side, the better figure lit
let A1=null,B1=null;
function versus(a){if(a&&P[a])[A1,B1]=[+a,B1==a?null:B1];if(!P[A1])A1=D.sq.cap;if(!P[B1]||B1==A1)B1=ring().find(i=>i!=A1&&P[i].t==P[A1].t)||ring().find(i=>i!=A1);
 const a1=P[A1],b1=P[B1],opt=v=>[["Your team",ring().map(i=>[i,P[i].n])],["Your watchlist",Object.keys(S.watch).filter(i=>P[i]&&!mine(i)).map(i=>[i,P[i].n])],["Everyone",D.players.filter(p=>!mine(p.id)&&!S.watch[p.id]).sort((x,y)=>y.pts-x.pts).slice(0,250).map(p=>[p.id,`${p.n}, ${club(p.c)}`])]].filter(x=>x[1].length),side=(p,id)=>`<div><a href="#p-${p.id}">${shirt(p)}</a>${pick(id,p.id,opt())}</div>`;
 const low=new Set(["yellow"]),rows=Object.entries(ALL).filter(([k])=>k!="fixtures"&&k!="book").map(([k,f])=>{const x=f[1](a1),y=f[1](b1);if(x==null&&y==null)return"";const w=x==null||y==null||x==y||/^(price|bought|owned)$/.test(k)?0:(x>y)!=low.has(k)?1:2,s=(p,v)=>v==null?"–":f[2](p);return`<div class="vr"><strong class="${w==1?"w":""}">${s(a1,x)}</strong><span>${f[0]}</span><strong class="${w==2?"w":""}">${s(b1,y)}</strong></div>`}).join("");
 const sw=mine(A1)!=mine(B1)&&!D.past?(mine(A1)?[a1,b1]:[b1,a1]):null,money=sw&&D.sq.bank+(D.sq.sell[sw[0].id]??0)-sw[1].cost,ok=sw&&sw[0].t==sw[1].t&&money>=0;
 return head("Side by side")+`<section><div class="vs">${side(a1,"va")}${side(b1,"vb")}</div><div class="vf"><div>${cells(a1.fx,3)}</div><span>Next three</span><div>${cells(b1.fx,3)}</div></div>${rows}
 ${ok?`<p class="fine">Swapping ${esc(sw[0].n)} for ${esc(sw[1].n)} would leave ${m1(money)}.</p><button class="btn" data-made="${sw[0].id}-${sw[1].id}">I’ve made this transfer</button>`:sw&&sw[0].t==sw[1].t?`<p class="fine">${esc(sw[1].n)} costs ${m1(-money)} more than you have.</p>`:""}
 <p class="fine">Odds: ${out(URL.g,"Pundit")}. Everything else: ${out(URL.fpl,"FPL")}.</p></section>`}

// ---------- 5. more: a short list, each line already answering
const LG=()=>D.league&&D.league.rows.some(r=>r.me)?D.league:null,nth=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
function more(){const fl=D.sq.ids.map(i=>P[i]).filter(doubt).sort(byFlag),L=LG(),me=L?.rows.find(r=>r.me),w=Object.keys(S.watch).filter(i=>P[i]).length;
 return head("More","","team")+`<section><input id="find" type="search" placeholder="Find a player" aria-label="Find a player" autocomplete="off" autocapitalize="off" spellcheck="false"><div id="hits"></div><div id="list">
 ${row("Fitness",fl.length?fl.length==1?`${esc(fl[0].n)} ${flagW(fl[0])}`:plural(fl.length,"flag"):"All clear","#fitness")}
 ${row("Transfers",`${D.sq.ft} free, ${m1(D.sq.bank)}`,"#transfers")}
 ${row("Side by side","Any two players","#vs")}
 ${row("Watchlist",w?plural(w,"player"):"Empty","#watch")}
 ${D.season?.length?row("Your season",plural(D.total,"point"),"#season"):""}
 ${me?row("Mini-league",`${nth(me.r)} of ${L.of}`,"#league"):""}
 ${row("Deadlines","Then "+dayW((D.deadlines.filter(d=>d[0]>nowGw()[0])[0]||nowGw())[1]),"#deadlines")}
 ${row("Sources",`Checked ${hm(read())}`,"#sources")}</div></section>`}
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ø/gi,"o").replace(/ß/g,"ss").toLowerCase();
function find(q){q=norm(q.trim());const on=q.length>1,L=on?D.players.filter(p=>norm(p.n+" "+p.f+" "+D.teams[p.c]).includes(q)).sort((a,b)=>norm(b.n).startsWith(q)-norm(a.n).startsWith(q)||b.pts-a.pts).slice(0,12):[];$("#list").hidden=on;$("#hits").innerHTML=on?L.map(p=>man(p,plural(p.pts,"point"))).join("")||"<p>Nobody by that name.</p>":""}

const notes=()=>{const L=(D.notes&&D.notes.gw==nowGw()[0]?D.notes.items:[]).filter(n=>P[n.id]&&(mine(n.id)||S.watch[n.id]));return L.length?`<h2>What managers said</h2>${L.map(n=>{const s=D.notes.src[n.from||0];return`<div class="qt"><b>${esc(P[n.id].n)}</b>${n.q.map(q=>`<blockquote>“${esc(q)}”</blockquote>`).join("")}<p>${esc(n.who)}. ${out(s[1],esc(s[0]))}</p></div>`}).join("")}`:""};
let hunt=null,busy=false;
function fitness(){const own=ring().map(i=>P[i]),W=Object.keys(S.watch).map(i=>P[i]).filter(p=>p&&!mine(p.id)),fl=[...own,...W].filter(doubt).sort(byFlag),nr=own.filter(near),oth=D.players.filter(p=>doubt(p)&&p.ch!==0&&p.own>=3&&!own.includes(p)&&!W.includes(p)).sort((a,b)=>b.own-a.own).slice(0,12),big1=D.players.filter(p=>doubt(p)&&!p.ch&&p.own>=3&&!own.includes(p)).sort((a,b)=>b.own-a.own).slice(0,12);
 const L=a=>a.map(p=>`<a class="rw man two" href="#p-${p.id}">${shirt(p)}<b>${esc(p.n)}<small>${reason(p)}</small></b>${flag(p)}</a>`).join("");
 return head("Fitness",fl.length?plural(fl.length,"flag")+" on your players":"No flags on your players")+`<section>${L(fl)}${nr.length?`<h2>One yellow from a ban</h2>${nr.map(p=>man(p,`${p.yc} yellows`)).join("")}`:""}${notes()}
 ${ask?`<h2>Latest news</h2>${hunt?`<div class="qt">${hunt.text.split(/\n+/).filter(Boolean).map(x=>`<p>${esc(x.replace(/[*#_]/g,"").replace(/^[-•]\s*/,""))}</p>`).join("")}${hunt.src.map(x=>`<p>${out(x.url,esc(x.title||"Source"))}</p>`).join("")}</div>`:""}<button class="btn" data-hunt${busy?" disabled":""}>${busy?"Searching":"Search now"}</button><p class="fine">Uses a little of your Claude allowance.</p>`:""}
 ${fold("Doubts elsewhere",plural(oth.length,"player"),L(oth)||"<p>None among well-owned players.</p>")}${fold("Out or banned elsewhere",plural(big1.length,"player"),L(big1)||"<p>None among well-owned players.</p>")}
 <p class="fine">Flags: ${out("https://fantasy.premierleague.com/the-scout/player-news","FPL")}, checked ${lo(read())}. Elsewhere means players owned by at least 3%.</p></section>`}
async function goHunt(){if(!ask||busy)return;busy=true;draw(true);const [g,iso]=nowGw(),L=[...D.sq.ids,...Object.keys(S.watch)].map(i=>P[i]).filter(Boolean).map(p=>`${p.f} (${D.teams[p.c]})`).join(", ");
 try{const a=await ask(`Search the web. Today is ${new Date().toDateString()}. Premier League Gameweek ${g} has its Fantasy Premier League deadline at ${iso}. List what recent reports say about injury, suspension, illness, rotation or a likely start for these players: ${L}. One line for each player with real news, as "Surname: news", with the date and who said it. Use only pages from the last seven days. Plain British English, no markdown, at most 160 words. Say so plainly if you cannot confirm something. Never guess, predict or advise.`,{webSearch:true,cache:false});hunt={text:String(a.text||"").slice(0,2500),src:(a.sources||[]).filter(x=>/^https?:\/\//.test(x.url)).slice(0,5)}}
 catch(e){toast(e?.code=="not_granted"?"Allow Claude on this page to use this":e?.code=="rate_limited"?"Too many searches for now. Try later":"The search didn’t work. Try again")}busy=false;if(here=="fitness")draw(true)}

let sell=null,buyBy="last",buyN=10;
function reach(){const o=P[sell],money=D.sq.bank+(D.sq.sell[o.id]??o.cost),n={};for(const i of D.sq.ids)if(i!=o.id)n[P[i].c]=(n[P[i].c]||0)+1;const f=ALL[buyBy];return D.players.filter(p=>p.t==o.t&&!mine(p.id)&&!D.avoid?.includes(p.tm)&&p.cost<=money&&(n[p.c]||0)<3&&f[1](p)!=null).sort((a,b)=>f[1](b)-f[1](a)||b.pts-a.pts)}
function transfers(){if(!sell||!mine(sell))sell=ring().find(i=>P[i].t>1);const W=[...ring(),...Object.keys(S.watch).map(Number)].filter((i,k,a)=>P[i]&&a.indexOf(i)==k).map(i=>P[i]),mv=W.filter(due),L=reach(),f=ALL[buyBy];
 return head("Transfers",`${D.sq.ft} free, ${m1(D.sq.bank)} in the bank`)+`<section>${S.made?`<button class="btn" data-unmade>Undo the transfer you told me about</button>`:""}
 <h2>Price changes</h2>${mv.length?mv.map(p=>man(p,move(p))).join(""):"<p>None due for your team or watchlist.</p>"}${fold("Everyone due",plural(D.players.filter(due).length,"player"),D.players.filter(due).sort((a,b)=>b.own-a.own).slice(0,30).map(p=>man(p,move(p))).join("")||"<p>None.</p>")}
 <h2>Who you could afford</h2><div class="swap"><div><small>If you sell</small>${pick("sell",sell,[["",ring().map(i=>[i,P[i].n])]])}</div><div><small>Ranked by</small>${pick("buyby",buyBy,Object.entries(FIG).map(([g,o])=>[g,Object.entries(o).filter(([k])=>k!="fixtures"&&k!="book").map(([k,x])=>[k,x[0]])]))}</div></div>
 ${L.slice(0,buyN).map(p=>`<a class="rw man two" href="#vs-${sell}-${p.id}">${shirt(p)}<b>${esc(p.n)} ${flag(p)}<small>${esc(club(p.c))}, ${m1(p.cost)}</small></b><span>${f[2](p)}</span></a>`).join("")||"<p>Nobody has this figure within your budget.</p>"}${L.length>buyN?'<button class="btn" data-buy>Show more</button>':""}
 <p class="fine">${(D.avoid||[]).length?"Newcastle are left out, as you asked. ":""}Price changes are FPL’s own projection. ${/Pundit/.test(f[3])?`Odds: ${out(f[4],"Pundit")}. `:""}Records: ${out(URL.fpl,"FPL")}, checked ${lo(read())}.</p></section>`}

const watchP=()=>{const W=Object.keys(S.watch).map(i=>P[i]).filter(Boolean).sort((a,b)=>b.pts-a.pts);return head("Watchlist",W.length?plural(W.length,"player"):"")+`<section>${W.map(p=>`<a class="rw man two" href="#p-${p.id}">${shirt(p)}<b>${esc(p.n)} ${flag(p)}<small>${p.fx[0]?fx(p.fx[0]):"No game"}, ${m1(p.cost)}</small></b><span>${last(p,PT)}</span></a>`).join("")||"<p>Find a player under More, open Everything, then add them.</p>"}${W.length?`<p class="fine">Points in the last five gameweeks, from ${out(URL.fpl,"FPL")}.</p>`:""}</section>`};

function season(){const X=D.season,rk=X.map(x=>x[2]),z=X.at(-1),best=X.reduce((a,x)=>x[2]<a[2]?x:a),lo=Math.log(Math.min(...rk)),hi=Math.log(Math.max(...rk)),pt=X.map((x,i)=>[6+i*388/Math.max(1,X.length-1),14+(Math.log(x[2])-lo)/((hi-lo)||1)*120]),c=(D.cards||[])[0];
 return head(nth(z[2]).replace(/^\d+/,n=>big(+n)),`overall, with ${plural(D.total,"point")}`)+`<section><svg class="rank" viewBox="0 0 400 150" role="img" aria-label="Overall rank by gameweek, now ${big(z[2])}"><path d="M${pt.map(p=>p.map(v=>v.toFixed(1)).join(" ")).join("L")}"/><circle cx="${pt[X.indexOf(best)][0]}" cy="${pt[X.indexOf(best)][1]}" r="5"/><circle cx="${pt.at(-1)[0]}" cy="${pt.at(-1)[1]}" r="5"/></svg><p class="ax"><span>Gameweek ${X[0][0]}</span><span>Gameweek ${z[0]}</span></p>
 ${row("Best rank",`${big(best[2])}, Gameweek ${best[0]}`)}${row("Weeks above average",`${X.filter(x=>x[1]-x[4]>x[5]).length} of ${X.length}`)}${row("Points left on your bench",sum(X,x=>x[3]))}${row("Captain was your top scorer",`${X.filter(x=>x[7]>=x[9]).length} of ${X.length}`)}
 ${fold("Every gameweek",`Last, ${z[1]}`,`<table><thead><tr><th></th><th>You</th><th>Average</th><th>Captain</th></tr></thead><tbody>${[...X].reverse().map(x=>`<tr><th>Gameweek ${x[0]}</th><td>${x[1]}</td><td>${x[5]}</td><td>${P[x[6]]?esc(P[x[6]].n):"–"} ${x[7]}</td></tr>`).join("")}</tbody></table>`)}
 ${c?fold(`Your team in Gameweek ${c.gw}`,plural(c.you,"point"),c.p.filter(x=>P[x[0]]).map(([i,a,k])=>man(P[i],(k?a*k:a)+(k>1?", captain":k?"":", bench"))).join("")):""}
 <p class="fine">From ${out(`https://fantasy.premierleague.com/entry/${D.entry}/history`,"FPL")}.</p></section>`}

let allR=false;
function league(){const L=LG();if(!L)return head("Mini-league","None found");const R=L.rows,me=R.find(r=>r.me),V=allR?R:R.filter(r=>r.r<=3||Math.abs(r.r-me.r)<=3),nm=r=>r.me?"You":r.n?esc(r.n):nth(r.r)+" place",oth=R.filter(r=>!r.me),cnt={};for(const r of oth)for(const [i] of r.p)cnt[i]=(cnt[i]||0)+1;
 const top=Object.keys(cnt).filter(i=>P[i]&&!mine(i)).sort((a,b)=>cnt[b]-cnt[a]).slice(0,8),rare=D.start.filter(i=>P[i].t>1).sort((a,b)=>(cnt[a]||0)-(cnt[b]||0)).slice(0,5);
 return head(`${nth(me.r)} of ${L.of}`,me.r==1?"You lead":`${plural(R[0].tot-me.tot,"point")} behind the leader`)+`<section>${V.map(r=>`<div class="rw lg${r.me?" me":""}"><i>${r.r}</i><b>${nm(r)}<small>${r.gp} ${L.play?"so far":"last week"}</small></b><span>${big(r.tot)}</span></div>`).join("")}${allR||V.length==R.length?"":`<button class="btn" data-rivals>Show all ${R.length}</button>`}
 ${fold("They own, you don’t",esc(P[top[0]]?.n||"Nobody"),top.map(i=>man(P[i],`${cnt[i]} of ${oth.length}`)).join(""))}${fold("You own, few others do",esc(P[rare[0]]?.n||"Nobody"),rare.map(i=>man(P[i],`${cnt[i]||0} of ${oth.length}`)).join(""))}
 <p class="fine">Teams from Gameweek ${L.gw}, from FPL.${L.n?"":" Names are left out because this address is public."}</p></section>`}

const deadlines=()=>head("Deadlines","UK time")+`<section><a class="btn" href="webcal://838matthew.github.io/floodlit/deadlines.ics">Add them all to my calendar</a>${D.deadlines.filter(d=>new Date(d[1])>Date.now()).map(d=>row(`Gameweek ${d[0]}`,new Date(d[1]).toLocaleDateString("en-GB",{...uk,weekday:"short",day:"numeric",month:"short"})+", "+hm(d[1]))).join("")}<p class="fine">From ${out(URL.fix,"FPL")}. If one moves, your calendar follows.</p></section>`;

function sources(){const c=D.check,o=D.odds;return head("Sources",`Checked ${lo(read())}`)+`<section><button class="btn" data-fresh>Check again now</button>
 ${fold("Records, prices and flags","FPL",`<p>Every points total, price, flag, fixture and rating is FPL’s own. ${c?`${big(c.facts)} facts matched a second reading ${lo(c.at)}. If one is wrong, the whole update is refused.`:""}</p><p>${out(URL.fpl,"Player records")} ${out(URL.fix,"Fixtures")}</p><p>Records run to Gameweek ${D.done}. Expected goals and assists are measured by Opta. Flags, ratings and price projections are FPL’s judgement.</p>`)}
 ${fold("Odds",o?at(o.read):"Not read yet",`<p>Shown exactly as each page printed them.</p><p>${out(URL.g,"Pundit, scorers and assists")} ${out(URL.cs,"Pundit, clean sheets")}</p>${D.books?`<p>Every bookmaker’s price comes through ${out(URL.api,"The Odds API")}, read ${lo(D.books.read)}. The percentage is 100 divided by the price, which includes the bookmaker’s margin. ${Object.keys(D.books.p).length} players are priced.</p>`:""}${o?.prices?`<p>Bookmaker prices: ${[...new Map(o.prices.map(x=>[x.u,x])).values()].map(x=>out(x.u,esc(P[x.id]?.n||x.by))).join(" ")}</p>`:""}<p>Pundit prints only its ten likeliest scorers and assisters. Odds move, so a page may have changed since${o?.dated?`. Its scorer page was dated ${esc(o.dated)}`:""}.</p>`)}
 ${fold("Quotes",D.notes?at(D.notes.read):"None yet",(D.notes?.src||[]).map(([t,u])=>`<p>${out(u,esc(t))}</p>`).join("")||"<p>Read before each deadline.</p>")}
 ${LOG.length?fold("Every check",hm(LOG[0].at),LOG.slice(0,24).map(e=>row(at(e.at),e.ok?(e.ch||[]).length?plural(e.ch.length,"change"):"No change":"Refused, kept the last good one")).join("")):""}
 <p class="fine">Floodlit makes no predictions and recommends nobody.</p></section>`}

// ---------- moving between pages. The shirt you touch becomes the player, and the floodlights turn
const PAGES={team,compare,more,fitness,transfers,watch:watchP,season,league,deadlines,sources},OLD={lineup:"compare",captain:"compare",odds:"compare",fixtures:"compare",players:"more",everyone:"compare",prices:"transfers",rivals:"league",result:"season",news:"fitness",cards:"fitness",updates:"sources"};
let here="",trail=[];const spot={};history.scrollRestoration="manual";
const route=()=>{const h=location.hash.slice(1)||"team",m=h.match(/^(p|all|vs)(?:-(\d+))?(?:-(\d+))?$/);if(m){if(m[1]=="vs"){if(P[m[3]])B1=+m[3];return[h,()=>versus(m[2]),"deep"]}if(P[m[2]])return[h,()=>(m[1]=="p"?player:everything)(P[m[2]]),m[1]=="p"?"lit":"deep"]}const k=PAGES[h]?h:OLD[h]||"team";return[k,PAGES[k],k=="team"?"home":"deep"]};
function draw(quiet){if(!D)return;const [h,page,mood]=route(),y=scrollY,opened=quiet&&here==h?[...view.querySelectorAll("details")].map(d=>d.open):null;
 if(here&&here!=h)spot[here]=y;if(here!=h){const k=trail.indexOf(h);k>=0?trail.length=k+1:trail.push(h);if(h=="team")trail=["team"]}const back=here!=h&&trail.at(-1)==h&&spot[h]!=null&&!quiet&&h in spot;here=h;
 document.body.dataset.mood=mood;view.innerHTML=page();if(opened)view.querySelectorAll("details").forEach((d,i)=>{if(opened[i]!=null)d.open=opened[i]});
 view.classList.toggle("in",!quiet);if(!quiet)scrollTo(0,back?spot[h]:0);else scrollTo(0,y);if(back)delete spot[h]}
function go(){if(!D)return;const from=here,pid=id=>/^p-\d+$/.test(id)&&id.slice(2),to=location.hash.slice(1)||"team",a=pid(to),b=pid(from),src=a&&view.querySelector(`.pl[data-id="${a}"] .sh img, a[href="#p-${a}"] img`);
 if(!document.startViewTransition||calm())return draw();if(src&&!b)src.style.viewTransitionName="hero";
 const t=document.startViewTransition(()=>{draw();const h=view.querySelector(".hero");if(h)h.style.viewTransitionName="hero";else if(b){const e=view.querySelector(`.pl[data-id="${b}"] .sh img`);if(e)e.style.viewTransitionName="hero"}});
 t.finished.finally(()=>view.querySelectorAll("img").forEach(i=>i.style.viewTransitionName=""))}
addEventListener("hashchange",go);

// ---------- touch
addEventListener("change",e=>{const t=e.target,v=t.value;if(t.id=="by"||t.id=="who"){t.id=="by"?by=v:who=v;show=20;try{sessionStorage.setItem("floodlit.cmp",JSON.stringify([by,who]))}catch{}t.parentNode.querySelector("span").textContent=t.selectedOptions[0].textContent;$("#rank").innerHTML=ranked();return}
 if(t.id=="sell"||t.id=="buyby"){t.id=="sell"?sell=+v:buyBy=v;buyN=10;return draw(true)}if(t.id=="va"||t.id=="vb"){t.id=="va"?A1=+v:B1=+v;history.replaceState(null,"",`#vs-${A1}-${B1}`);here="vs-"+A1+"-"+B1;return draw(true)}});
addEventListener("input",e=>{if(e.target.id=="find")find(e.target.value)});
addEventListener("click",e=>{const b=e.target.closest("[data-back],[data-bench],[data-show],[data-buy],[data-watch],[data-made],[data-unmade],[data-rivals],[data-fresh],[data-hunt]");if(!b){if(bench&&e.target.closest(".home")&&!e.target.closest("a"))setBench(false);return}const d=b.dataset;
 if("back"in d){const p=trail.at(-2);if(p){e.preventDefault();location.hash=p}return}
 if("bench"in d)return setBench(!bench);if("show"in d){show+=40;$("#rank").innerHTML=ranked();return}if("buy"in d){buyN+=20;return draw(true)}
 if("rivals"in d){allR=true;return draw(true)}if("fresh"in d)return fresh(true);if("hunt"in d)return goHunt();
 if(d.watch){const i=d.watch,p=P[i];if(S.watch[i]){delete S.watch[i];save("watch/"+i,null);toast(`${p.n} removed`)}else{S.watch[i]={name:p.n,club:p.c,added:new Date().toISOString().slice(0,10),by:"you"};save("watch/"+i,S.watch[i]);toast(`Watching ${p.n}`)}return draw(true)}
 if(d.made){S.made={gw:D.gw,moves:[...(S.made?.moves||[]),d.made.split("-").map(Number)]};save("prefs/made",S.made);applyMade();location.hash="team";return toast("Your team is updated here")}
 if("unmade"in d){S.made=null;save("prefs/made",null);applyMade();draw(true);return toast("Back to your official team")}});
const setBench=v=>{bench=v;const h=$(".home");if(!h)return;h.classList.toggle("bn",v);$(".subs").inert=!v;$("[data-bench]").setAttribute("aria-expanded",v)};
// on a player, a sideways swipe moves to the next one in your team
let sx=null;addEventListener("touchstart",e=>{const t=e.touches[0];sx=e.touches.length==1&&t.clientX>28&&t.clientX<innerWidth-28?[t.clientX,t.clientY,Date.now()]:null},{passive:true});
const step=n=>{const o=view.querySelector(".one"),R=ring(),k=o?R.indexOf(+o.dataset.pid):-1;if(k<0)return;view.dataset.way=n>0?"on":"back";const to="p-"+R[(k+n+R.length)%R.length];history.replaceState(null,"","#"+to);trail[trail.length-1]=to;here=to;draw();setTimeout(()=>delete view.dataset.way,500)};
addEventListener("touchend",e=>{if(!sx)return;const t=e.changedTouches[0],dx=t.clientX-sx[0],dy=t.clientY-sx[1],ok=Math.abs(dx)>56&&Math.abs(dx)>2*Math.abs(dy)&&Date.now()-sx[2]<700;sx=null;if(ok)step(dx<0?1:-1)},{passive:true});
addEventListener("keydown",e=>{if(e.target.matches("input,select"))return;if(e.key=="ArrowRight")step(1);if(e.key=="ArrowLeft")step(-1);if(e.key=="Escape"&&here!="team")location.hash=trail.at(-2)||"team"});

// ---------- the numbers
// once a deadline has passed, fixtures move on to the next gameweek and the old odds are dropped
function ahead(d){d.done=d.gw-1;d.oddsGw=d.gw;const g=(d.deadlines.find(x=>new Date(x[1])>Date.now())||d.deadlines.at(-1))[0],k=g-d.gw;if(k<1||k>2)return;d.past=d.gw;d.gw=g;for(const c in d.run)d.run[c]=d.run[c].filter(f=>f[0]>=g);d.odds=null;
 const L=d.live;if(L&&L.gw==d.past&&L.bank!=null){d.sq.bank=L.bank;d.sq.ft=L.chip=="freehit"||L.chip=="wildcard"?d.sq.ft:Math.min(5,d.sq.ft-Math.min(d.sq.ft,Math.max(0,L.tr-(d.sq.made||0)))+1)}else d.sq.ft=Math.min(5,d.sq.ft+1);d.sq.gw=g}
function take(d){ahead(d);D=d;for(const p of d.players){if(p.n=="N.Jackson")p.n="Jackson";p.fx=d.run[p.c]||[]}P=Object.fromEntries(d.players.map(p=>[p.id,p]));
 if(isLive()){const k=D.live.picks.filter(x=>P[x[0]]);D.sq.ids=k.map(x=>x[0]);D.start=D.sq.ids.slice(0,11);D.sq.cap=(k.find(x=>x[2])||k[0])[0];D.sq.vice=(k.find(x=>x[3])||k[1])[0];for(const i of D.sq.ids)D.sq.sell[i]??=P[i].cost}
 OFF={sq:structuredClone(D.sq),start:[...D.start]};applyMade()}
// a transfer made before the deadline is not public yet, so the person tells the app and it is laid over the official team
function applyMade(){D.sq=structuredClone(OFF.sq);D.start=[...OFF.start];const m=S.made;if(!m)return;if(m.gw!=D.gw||m.moves.some(([o,i])=>!P[o]||!P[i])){S.made=null;local();return}
 for(const [o,i] of m.moves){if(!D.sq.ids.includes(o)||D.sq.ids.includes(i))continue;D.sq.bank+=(D.sq.sell[o]??P[o].cost)-P[i].cost;D.sq.sell[i]=P[i].cost;delete D.sq.sell[o];D.sq.ft=Math.max(0,D.sq.ft-1);D.sq.ids=D.sq.ids.map(x=>x==o?i:x);D.start=D.start.map(x=>x==o?i:x);if(D.sq.cap==o)D.sq.cap=i;if(D.sq.vice==o)D.sq.vice=i}}
const readLog=()=>WEB?fetch("log.json",{cache:"no-cache"}).then(r=>r.ok?r.json():[]).then(l=>{LOG=l}).catch(()=>{}):Promise.resolve();
let asked=Date.now();async function fresh(tell){asked=Date.now();const was=D&&read();try{const r=await fetch("data.json",{cache:"no-cache"});if(!r.ok)throw 0;take(await r.json());await readLog();if(document.activeElement?.id!="find")draw(true);if(tell)toast(read()!=was?"New numbers are in":navigator.onLine===false?"No signal. These are the last numbers read":"You have the latest numbers")}catch{if(tell)toast("Couldn’t connect. Try again")}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&D&&Date.now()-asked>6e5)fresh()});
let minute=null;setInterval(()=>{if(!D||document.hidden)return;const g=nowGw()[0];if(minute!=null&&g!=minute)fresh();minute=g},3e4);
fetch("data.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{take(d);if(!known)for(const i of d.seed?.watch||[])if(P[i])S.watch[i]={name:P[i].n,club:P[i].c,added:d.read.slice(0,10),by:"you"};draw();requestAnimationFrame(()=>document.body.classList.add("on"));readLog();connect()}).catch(()=>{document.body.classList.add("on");view.innerHTML='<p class="wait">The numbers didn’t load. Close this and open it again.</p>'});
