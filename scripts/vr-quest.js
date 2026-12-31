/* ================================================================
   MEDE O JOGO EM VR NO QUEST DE VERDADE: quatro lugares do mapa, ~50 s.

     node scripts/vr-quest.js https://endereco-publicado/ [opções]
     node scripts/vr-quest.js <pasta de uma cópia do repo> [opções]
       --cpu   perfil do processador no canhão, por função
       --foto  o que o headset mostra em cada lugar
       --variante=nome=liga;;desliga   troca algo em jogo e mede dos dois lados

   Recusa se houver alguém com o aparelho na cabeça ou bateria < 25 %, e devolve
   o aparelho ao normal em qualquer saída. Uma medição por vez. A cópia local
   abre em localhost, que pede a permissão de VR ao dono; o endereço publicado já
   tem a dele. As lições estão na skill vr-quest, "Medir no aparelho".
   ================================================================ */
/* global __game, __MP, __xrl */
'use strict';
const espera=ms=>new Promise(r=>setTimeout(r,ms));const fs=require('fs'),path=require('path');
const {execFileSync,spawn}=require('child_process');const adb=(...a)=>execFileSync('adb',a,{encoding:'utf8',maxBuffer:1e8}).trim();
const lim=(p,ms,n)=>Promise.race([p,espera(ms).then(()=>{throw new Error('tempo: '+n)})]);const med=a=>a.length?a.sort((x,y)=>x-y)[a.length>>1]:null;
const pp=require('puppeteer-core');
const T0=Date.now(),etapa=n=>process.env.ETAPAS&&console.log('  +'+((Date.now()-T0)/1000).toFixed(1)+' s',n);
const alvo=process.argv[2],ops=process.argv.slice(3),PORTA=5271;let srv,b,lc,mexeu=false,acabou=false;
const fim=async c=>{acabou=true;try{if(b){const p=(await b.pages())[0];await lim(p.evaluate(()=>window.__game&&window.__game.XR.presenting&&window.__game.XR.exit()),4000,'sair');await lim(p.goto('about:blank'),5000,'vazia');}}catch{}
 try{b&&await b.disconnect()}catch{};try{lc&&lc.kill()}catch{};try{srv&&srv.kill()}catch{};for(const a of [['forward','--remove','tcp:9333'],['reverse','--remove','tcp:'+PORTA]])try{execFileSync('adb',a,{stdio:'ignore'})}catch{}
 if(mexeu)try{adb('shell','am','broadcast','-a','com.oculus.vrpowermanager.automation_disable')}catch{};process.exit(c)};
/* Morrer calado (navegador que fecha no meio da conexão deixa a espera sem dono)
   largava o aparelho acordado para sempre: a saída desfaz, venha de onde vier. */
process.on('exit',()=>{if(!acabou){console.log('ERRO a medição parou no meio, sem resposta do navegador');process.exitCode=1}if(mexeu)try{execFileSync('adb',['shell','am','broadcast','-a','com.oculus.vrpowermanager.automation_disable'],{stdio:'ignore'})}catch{}});
process.on('SIGTERM',()=>fim(143));process.on('SIGINT',()=>fim(130));
(async()=>{
 const MEU={test:u=>u.startsWith(alvo)||/localhost:5271|about:blank|panel-app-nav/.test(u)};
 if(!/\tdevice$/m.test(adb('devices')))throw new Error('Quest não autorizado ou desligado. NÃO use adb reconnect/kill-server.');
 if(/State: *HEADSET_MOUNTED/.test(adb('shell','dumpsys','vrpowermanager')))throw new Error('EM USO: alguém está com o Quest na cabeça. Tente depois.');
 const bat=+(/level: (\d+)/.exec(adb('shell','dumpsys','battery'))||[])[1];if(bat<25)throw new Error('bateria em '+bat+' %: não medir');
 let url=alvo;
 if(!/^https:/.test(alvo||'')){if(!alvo)throw new Error('diga o endereço publicado ou a pasta da cópia');srv=spawn('node',[path.join(alvo,'server.js')],{cwd:alvo,env:{...process.env,PORT:PORTA,WORLD_SEED:'424242'},stdio:'ignore'});
  for(let i=0;i<80;i++){if(await fetch('http://127.0.0.1:'+PORTA).then(r=>r.ok).catch(()=>0))break;await espera(250)}adb('reverse','tcp:'+PORTA,'tcp:'+PORTA);url='http://localhost:'+PORTA+'/';}
 mexeu=true;adb('shell','am','broadcast','-a','com.oculus.vrpowermanager.prox_close');await espera(3000);
 const tem=()=>/@chrome_devtools_remote/.test(adb('shell','cat /proc/net/unix'));
 const frente=()=>adb('shell','am','start','-n','com.oculus.browser/.OculusLauncherActivity');frente();for(let i=0;i<15&&!tem();i++)await espera(1000);
 if(!tem()){const t=(/topResumedActivity.*?(\S+\/\S+)/.exec(adb('shell','dumpsys activity activities | grep topResumedActivity || true'))||[])[1]||'?';throw new Error(/guardian/i.test(t)?'o Quest está com um aviso de segurança na frente (sala escura ou limite): acenda a luz; quem responde é quem está com ele':'o navegador do Quest não abriu o canal de medição; na frente: '+t)}
 await espera(1500);
 adb('forward','tcp:9333','localabstract:chrome_devtools_remote');
 const l=(await (await fetch('http://127.0.0.1:9333/json/list')).json()).filter(t=>t.type==='page');
 etapa('abas '+l.map(t=>t.url.slice(0,40)).join(' '));const meu=l.filter(t=>MEU.test(t.url));for(const t of meu.slice(1))await fetch('http://127.0.0.1:9333/json/close/'+t.id);
 b=await lim(pp.connect({browserURL:'http://127.0.0.1:9333',protocolTimeout:60000,defaultViewport:null}),20000,'conectar ao navegador');
 const p=(await b.pages()).find(x=>MEU.test(x.url()));if(!p)throw new Error('sem aba livre no navegador do Quest');
 etapa('conectado '+p.url());p.on('pageerror',e=>console.log('ERRO DE PAGINA',e.message.slice(0,200)));await lim(p.bringToFront(),5000,'frente').catch(()=>{});
 await lim(p.goto(url,{waitUntil:'domcontentloaded',timeout:40000}),42000,'abrir');await p.waitForFunction('window.__game&&window.__game.XR&&document.querySelector("#btnVR.principal")&&!document.getElementById("btnNew").classList.contains("disabled")',{timeout:45000,polling:300});
 etapa('jogo pronto');const desenha=()=>lim(p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(document.visibilityState))))),4000,'sem quadro').catch(e=>e.message);
 for(let i=0;i<5;i++){const v=await desenha();etapa('aba '+v);if(v==='visible')break;frente();await espera(2000)}
const linhas=[];lc=spawn('adb',['logcat','-T','1','-s','VrApi:V']);lc.stdout.on('data',d=>String(d).split('\n').forEach(x=>/FPS=/.test(x)&&linhas.push(x)));
 await p.evaluate(()=>{const o=navigator.xr.requestSession.bind(navigator.xr);window.__xrl=[];navigator.xr.requestSession=async(...a)=>{__xrl.push('pedido');try{const r=await o(...a);__xrl.push('ok');return r}catch(e){__xrl.push(e.name+': '+e.message);throw e}}});
 await p.click('#btnVR');
 await p.waitForFunction('__game.XR.presenting&&__MP.renderer.xr.getSession()?.visibilityState==="visible"',{timeout:15000,polling:200}).catch(async()=>{if(await p.evaluate(()=>/NotSupported/.test(__xrl.join())&&navigator.permissions.query({name:'xr'}).then(q=>q.state==='granted',()=>false)))throw new Error('o navegador do Quest está PRESO: recusa o VR com a permissão concedida. Feche-o (adb shell am force-stop com.oculus.browser) e repita');throw new Error('não entrou em VR ('+await p.evaluate('__xrl.join()')+'). Só "pedido" = o Quest está mostrando a permissão de VR para '+url+', e quem aceita é o dono')});
 etapa('em VR');await p.evaluate(()=>{document.getElementById('btnNew').click();window.__sc=__MP.scene||__game.scene;window.__mede=ms=>new Promise(ok=>{const R=__MP.renderer,s=R.xr.getSession(),t=[],c=[],tr=[];let u=0,n=0,f0=performance.now();const f=a=>{if(n++>20){t.push(a-u);c.push(R.info.render.calls);tr.push(R.info.render.triangles)}u=a;if(performance.now()-f0<ms)s.requestAnimationFrame(f);else{const o=x=>x.sort((q,w)=>q-w);const m=t.reduce((x,y)=>x+y,0)/t.length;o(t);o(c);o(tr);ok({fpsJogo:+(1000/m).toFixed(1),p50:+t[t.length>>1].toFixed(1),p95:+t[Math.floor(t.length*.95)].toFixed(1),calls:c[c.length>>1],tris:tr[tr.length>>1]})}};s.requestAnimationFrame(f)})});
 etapa('clicou solo');await p.waitForFunction('__game.state.started',{timeout:8000});await p.evaluate(()=>{__game.player.invulnUntil=Infinity});
 const janela=async n=>{const i=linhas.length;const q=await lim(p.evaluate('__mede(4500)'),15000,n);const v=linhas.slice(i),g=re=>med(v.map(x=>+(re.exec(x)||[])[1]).filter(x=>!isNaN(x)));console.log(n.padEnd(16),JSON.stringify({...q,gpuAppMs:g(/App=([\d.]+)ms/),gpuPct:g(/GPU%=([\d.]+)/),temp:g(/Temp=([\d.]+)C/)}))};
 const vai=async n=>{await p.evaluate(n=>{const G=__game,a={inicio:[0,4],cidade:[-340,109],castelo:[-153,-257],canhao:[-90,380]}[n];G.player.pos.set(a[0],G.groundAt(a[0],a[1],999)+1,a[1]);G.player.vel.set(0,0,0)},n);await espera(3000)};
 for(const n of ['inicio','cidade','castelo','canhao']){await vai(n);await janela(n);if(ops.includes('--foto')&&await p.evaluate('__MP.renderer.xr.getSession()?.visibilityState==="visible"'))fs.writeFileSync(path.join(__dirname,'foto-'+n+'.png'),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1e8}))}
 for(const o of ops.filter(x=>x.startsWith('--variante='))){const [,n,c]=/^--variante=([^=]+)=(.*)$/s.exec(o);const [l1,d]=c.split(';;');await p.evaluate(l1+';0');await janela('~'+n);await p.evaluate((d||'0')+';0');await janela('~sem '+n)}
 if(ops.includes('--cpu')){const c=await p.createCDPSession();await c.send('Profiler.enable');await c.send('Profiler.setSamplingInterval',{interval:500});await p.evaluate(()=>{window.__q=0;const s=__MP.renderer.xr.getSession(),f=()=>{window.__q++;s.requestAnimationFrame(f)};s.requestAnimationFrame(f)});await c.send('Profiler.start');await espera(5000);const {profile}=await c.send('Profiler.stop');const q=await p.evaluate('window.__q');
  const N=new Map(profile.nodes.map(n=>[n.id,n])),self=new Map(),pai=new Map();profile.samples.forEach((s,i)=>self.set(s,(self.get(s)||0)+profile.timeDeltas[i]/1000));for(const n of profile.nodes)for(const k of n.children||[])pai.set(k,n.id);
  const nome=n=>n.callFrame.functionName+' '+n.callFrame.url.split('/').pop().slice(0,28)+':'+(n.callFrame.lineNumber+1),P={},T={};for(const [id,ms] of self){const m0=nome(N.get(id));P[m0]=(P[m0]||0)+ms;const v=new Set();for(let k=id;k;k=pai.get(k)){const m=nome(N.get(k));if(!v.has(m)){v.add(m);T[m]=(T[m]||0)+ms}}}
  const top=(o,k)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,k).map(([n,m])=>(m/q).toFixed(2).padStart(6)+' '+n).join('\n');console.log('== PROCESSADOR (canhao), ms por quadro, PROPRIO\n'+top(P,22)+'\n== TOTAL\n'+top(T,45))}
 await fim(0)})().catch(e=>{console.log('ERRO',e.message);void fim(1)});
