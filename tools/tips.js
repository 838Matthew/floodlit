// Writes the widget's data.json from the app's own numbers
const fs=require("fs"),d=require("../data.json"),{FL}=require("../squad.js"),cfg=require("./team.json");
const P=Object.fromEntries(d.players.map(p=>[p.id,p])),N=p=>p.n=="N.Jackson"?"Jackson":p.n,TAB=Object.fromEntries(d.players.map(p=>[p.id,{id:p.id,t:p.t,team:p.tm,cost:p.cost,own:p.own,g:p.g,tot:p.g.reduce((a,b)=>a+b,0),min:p.min}]));
const M=FL.moves(TAB,d.sq,{risk:1,hits:0,avoid:d.avoid,not:[],keep:cfg.keep}),m=M[0],cap=P[d.sq.cap],best=M.find(x=>!x.hold);
const ver=JSON.parse(process.argv[2]);
const o={at:d.read,gw:d.gw,move:m.hold?"Hold this week":m.out.map((i,k)=>N(P[i])+" to "+N(P[m.in[k]])).join(", "),why:m.hold?`Best swap adds ${best.gain.toFixed(1)} points in four games`:`Worth ${m.gain.toFixed(1)} points in four games`,
short:m.hold?`swap adds ${best.gain.toFixed(1)} points`:`move adds ${m.gain.toFixed(1)} points`,cap:{n:N(cap),c:cap.c,x:Math.round(cap.fx[0][4]*100)+"% to score",xp:TAB[d.sq.cap].g[0].toFixed(1)},ft:d.sq.ft,bank:"£"+(d.sq.bank/10).toFixed(1)+"m",squad:d.sq.ids.map(i=>[i,N(P[i])]),
watch:cfg.watch.map(i=>({id:i,n:N(P[i]),club:P[i].c,c:P[i].cost,v:ver[i]})),targets:[...new Set(M.flatMap(x=>x.hold?[]:x.in))].filter(i=>!cfg.watch.includes(i)).map(i=>[i,N(P[i])]),top:d.start.map(i=>[N(P[i]),P[i].c,+TAB[i].g[0].toFixed(1)]).sort((a,b)=>b[2]-a[2]).slice(0,5)};
fs.writeFileSync("/home/user/widget/data.json",JSON.stringify(o));console.log(JSON.stringify(o));
