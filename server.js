const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs');
const rooms=new Map(), types=['VÉRITÉ VISÉE','ANECDOTE','CROUSTY','JOKER'], gifts=['Bisous','Destinée','Cœur battant','Feu d’artifice','Ballon confession','Ferrari','Bisous Sakura'];
const questions=[['Qui dans la famille te fait le plus rire et pourquoi ?','Avec qui partirais-tu en vacances ?','Qui serait le pire partenaire dans un jeu de stratégie ?','À qui confierais-tu un secret ?','Qui est le plus mauvais perdant selon toi ?'],['Raconte ton plus gros fou rire en vocal.','Raconte un moment où tu as complètement raté une blague.','Raconte une rencontre inattendue dans la famille.','Raconte ton moment le plus drôle pendant une soirée Blackops.'],['Quel compliment inattendu aimerais-tu faire à un membre ?','Quelle petite bourde drôle n’as-tu jamais racontée ?','Quel duo imaginaire serait le plus drôle dans la famille ?','Quel membre te surprend le plus ?'],['Joker : cœur de doigt !']];
const token=()=>crypto.randomBytes(24).toString('hex'), pick=a=>a[crypto.randomInt(a.length)];
function view(r){return {code:r.code,players:r.players.map(({id,name,count,gages})=>({id,name,count,gages})),phase:r.phase,chosen:r.chosen,category:r.category,question:r.question,spin:r.spin,history:r.history,gift:r.gift}}
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
function fail(msg){throw Error(msg)}
http.createServer(async(req,res)=>{try{
const u=new URL(req.url,'http://localhost');
if(u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(__dirname+'/index.html'))}
if(u.pathname==='/health')return send(res,200,{ok:true});
if(u.pathname!=='/api')return send(res,404,{error:'Introuvable'});
if(req.method!=='POST')return send(res,405,{error:'POST requis'});
let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)return send(res,413,{error:'Trop volumineux'})}
const b=JSON.parse(raw),name=String(b.name||'').trim().slice(0,30);
let r=rooms.get(String(b.code||'').toUpperCase()), p;
if(b.action==='create'){if(rooms.size>=200)fail('Trop de rooms');let code;do{code=crypto.randomBytes(3).toString('hex').slice(0,4).toUpperCase()}while(rooms.has(code));r={code,host:token(),players:[],phase:'ready',history:[],spin:null};rooms.set(code,r);return send(res,200,{token:r.host,host:true,state:view(r)})}
if(!r)fail('Room introuvable');
if(b.action==='join'){if(!name)fail('Pseudo obligatoire');if(r.players.length>=40)fail('Room complète');if(r.players.some(x=>x.name.toLowerCase()===name.toLowerCase()))fail('Pseudo déjà utilisé');p={id:crypto.randomUUID(),token:token(),name,count:0,gages:0};r.players.push(p);return send(res,200,{token:p.token,id:p.id,state:view(r)})}
const host=b.token===r.host;p=r.players.find(x=>x.token===b.token);if(!host&&!p)fail('Accès refusé');
const admin=()=>{if(!host)fail('Animateur uniquement')}, player=()=>{if(!p||p.id!==r.chosen)fail('Joueur désigné uniquement')};
if(b.action==='spin1'){admin();if(r.phase!=='ready'||!r.players.length)fail('Tirage indisponible');let a=r.players.filter(x=>r.players.length===1||!(r.last===x.id&&r.streak>=2));let weighted=a.flatMap(x=>Array(Math.max(1,8-Math.min(7,x.count))).fill(x));let w=pick(weighted);r.streak=r.last===w.id?(r.streak||0)+1:1;r.last=w.id;w.count++;r.chosen=w.id;r.category=null;r.question=null;r.gift=null;r.phase='choose';r.spin={wheel:1,items:r.players.map(x=>x.name),index:r.players.indexOf(w),id:token(),at:Date.now()};}
if(b.action==='spin2'){player();if(r.phase!=='choose'||Date.now()-r.spin.at<3500)fail('Attends la fin du tirage');let i=crypto.randomInt(4);r.category=types[i];r.question=pick(questions[i]);r.phase='answer';r.spin={wheel:2,items:types,index:i,id:token(),at:Date.now()};}
if(b.action==='gage'){player();if(r.phase!=='answer'||r.category===types[3]||Date.now()-r.spin.at<3500)fail('Gage indisponible');if(p.gages>=7)fail('Dernier palier atteint : tu peux passer gratuitement');r.gift=gifts[p.gages];r.phase='pending'}
if(b.action==='validate'){admin();if(r.phase!=='pending')fail('Aucun gage');let w=r.players.find(x=>x.id===r.chosen);w.gages++;r.history.unshift(w.name+' : gage '+r.gift);r.phase='ready'}
if(b.action==='next'||b.action==='pass'){if(b.action==='next')admin();else player();if(!['answer','pending','choose'].includes(r.phase))fail('Tour indisponible');r.history.unshift((r.players.find(x=>x.id===r.chosen)?.name||'Joueur')+' : '+(b.action==='pass'?'Passe':r.category||'Tour terminé'));r.phase='ready';r.gift=null;}
if(b.action==='remove'){admin();if(r.phase!=='ready')fail('Termine le tour');r.players=r.players.filter(x=>x.id!==b.id)}
r.history=r.history.slice(0,50);return send(res,200,{state:view(r)});
}catch(e){send(res,400,{error:e.message})}}).listen(process.env.PORT||3000,'0.0.0.0');
