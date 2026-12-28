{
const $=i=>document.getElementById(i),T=window.THREE,C=window.CANNON;
/* 可以調的設定 */
const RANDOM_MIN=2,RANDOM_MAX=11;      // 螢幕隨機數字的範圍（12 以上不可能贏）
const LIGHT=0xffae62;                  // 燈色
let target=null,on=false,sound=true,powered=true,phase='idle';

const say=t=>$('say').textContent=t;
const PIPS={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[-1,1],[1,1],[0,0]],6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]};
const die=n=>`<svg viewBox="0 0 40 40"><rect x="1.5" y="1.5" width="37" height="37" rx="8" fill="#fff" stroke="#141414" stroke-width="2"/>${PIPS[n].map(([x,y])=>`<circle cx="${20+x*9.5}" cy="${20+y*9.5}" r="3.8" fill="#141414"/>`).join('')}</svg>`;

/* 蜂鳴器 */
let ac;const beep=(f,t=.09,w=0,v=.05,type='square')=>{if(!sound||!ac)return;const o=ac.createOscillator(),g=ac.createGain(),a=ac.currentTime+w;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,a);g.gain.exponentialRampToValueAtTime(.0001,a+t);o.connect(g).connect(ac.destination);o.start(a);o.stop(a+t)};
for(const e of['pointerdown','keydown'])addEventListener(e,()=>{try{ac=ac||new AudioContext();ac.resume()}catch(x){}},true);

/* OLED 畫面 */
const oc=document.createElement('canvas');oc.width=128;oc.height=64;const ox=oc.getContext('2d');let otex;
function oled(t){ox.fillStyle='#000';ox.fillRect(0,0,128,64);if(powered&&t){ox.fillStyle='#fff';ox.textAlign='center';ox.textBaseline='middle';ox.font=`600 ${t.length>2?26:60}px Jost,"Noto Sans TC",sans-serif`;ox.fillText(t,64,35)}if(otex)otex.needsUpdate=true}

function ui(){
 $('act').textContent=!powered?'打開電源':phase==='roll'?'滾動中':phase==='read'?'讀取中':phase==='done'?'再玩一次':target?'擲骰子':'靠近檯燈';
 $('act').disabled=phase==='roll'||phase==='read';
 $('sound').textContent=sound?'聲音開':'聲音關';$('power').textContent=powered?'電源開':'電源關'}

function boot(){
let R;try{R=new T.WebGLRenderer({antialias:true})}catch(e){$('msg').textContent='這個瀏覽器無法顯示 3D，往下可以看作品介紹。';return}
const st=$('stage'),el=R.domElement;st.append(el);R.setPixelRatio(Math.min(devicePixelRatio,2));R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const sc=new T.Scene();sc.background=new T.Color(0x8d8d8d);
const cam=new T.PerspectiveCamera(32,1,5,5000);cam.up.set(0,0,1);
const eye=new T.PerspectiveCamera(66,1,2,1000);eye.up.set(1,0,0);eye.position.set(6.5,0,197);eye.lookAt(6.5,0,0);
const orb=new T.OrbitControls(cam,el);orb.enableDamping=true;orb.maxPolarAngle=1.52;orb.enablePan=false;orb.enableZoom=false;
let view='all',goal=null;const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const V={all:[[-690,-360,275],[22,0,118]],dish:[[-270,-205,235],[18,0,28]]};

/* 房間 */
const std=(c,r=.7,o={})=>new T.MeshStandardMaterial({color:c,roughness:r,...o});
const floor=new T.Mesh(new T.PlaneGeometry(9000,9000),std(0xb9b9b9,.8));floor.receiveShadow=true;sc.add(floor);
const wall=new T.Mesh(new T.PlaneGeometry(9000,3000),std(0xb9b9b9,.95));wall.up.set(0,0,1);wall.position.set(420,0,1500);wall.lookAt(-1000,0,1500);sc.add(wall);
const hemi=new T.HemisphereLight(0xffffff,0x8a8a8a,.34);sc.add(hemi);
const key=new T.DirectionalLight(0xffffff,.3);key.position.set(-420,-300,620);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-220,right:220,top:320,bottom:-220,near:100,far:1500});key.shadow.bias=-.0006;key.shadow.normalBias=.6;key.shadow.radius=6;sc.add(key);

/* 檯燈（取自 3D 模型） */
const dec=(s,A)=>new A(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
const shadeM=std(0xf6f4f1,.65,{emissive:LIGHT,emissiveIntensity:0,side:T.DoubleSide});
shadeM.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float vZ;').replace('#include <begin_vertex>','#include <begin_vertex>\nvZ=position.z;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vZ;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=mix(1.15,.45,smoothstep(190.,288.,vZ));')};
const white=std(0xf6f4f1,.6),lidM=std(0xf6f4f1,.65,{emissive:LIGHT,emissiveIntensity:0});
const M={cover:white,pole:white,shade:shadeM,lid:lidM,tray:white},PM={pcb_blue:0x15161a,glass_dark:0x05060a,plastic_blk:0x141414,gold:0xc9a24a,metal:0xb9bcc0,pcb_black:0x151515};
const lamp=new T.Group();sc.add(lamp);const sw=[];
for(const m of window.LAMP){const g=new T.BufferGeometry(),p=dec(m.p,Int16Array),n=dec(m.n,Int8Array);
 g.setAttribute('position',new T.BufferAttribute(Float32Array.from(p,x=>x/100),3));g.setAttribute('normal',new T.BufferAttribute(Float32Array.from(n,x=>x/127),3));g.setIndex(new T.BufferAttribute(dec(m.i,Uint16Array),1));
 const o=new T.Mesh(g,M[m.name]||std(PM[m.mat]||0x222222,.45));o.castShadow=!['tray','cam','oled'].includes(m.name);o.receiveShadow=m.name!=='shade'&&m.name!=='lid';lamp.add(o);if(m.name==='switch')sw.push(o)}
{const k=new T.Mesh(new T.CylinderGeometry(57,57,18,48),std(0x0c0c0c,.9));k.rotation.x=Math.PI/2;k.position.set(26.5,0,9.6);lamp.add(k)}
otex=new T.CanvasTexture(oc);
{const s=new T.Mesh(new T.PlaneGeometry(21.7,10.9),new T.MeshBasicMaterial({map:otex,toneMapped:false})),n=new T.Vector3(-.99,0,.14).normalize(),y=new T.Vector3(0,0,1).addScaledVector(n,-n.z).normalize(),x=y.clone().cross(n);s.matrixAutoUpdate=false;s.matrix.makeBasis(x,y,n).setPosition(-32.3,0,245);lamp.add(s)}
const down=new T.SpotLight(LIGHT,0,900,1.02,.7,1);down.position.set(26.5,0,212);down.target.position.set(26.5,0,0);down.castShadow=true;down.shadow.mapSize.set(1024,1024);down.shadow.camera.near=30;down.shadow.bias=-.0008;down.shadow.normalBias=.4;down.shadow.radius=6;sc.add(down,down.target);
const glow=new T.PointLight(LIGHT,0,1700,1.4);glow.position.set(26.5,0,250);sc.add(glow);
let cur=0;

/* 底座弧面：和 3D 模型同一條公式 */
const cx=26.5,LX=-20,DR=57;
function H(x,y){const px=x-cx;if(Math.hypot(px,y)>60)return 0;const a=px-LX,q=DR*DR-LX*LX,t=(LX*a+Math.sqrt(LX*LX*a*a+q*(a*a+y*y)))/q;return Math.min(31,21+10*t*t)}

/* 物理（單位：公分） */
const W=new C.World();W.gravity.set(0,0,-981);W.solver.iterations=20;W.broadphase=new C.NaiveBroadphase();
const md=new C.Material('d'),mg=new C.Material('g');W.addContactMaterial(new C.ContactMaterial(md,mg,{friction:.32,restitution:.34}));W.addContactMaterial(new C.ContactMaterial(md,md,{friction:.12,restitution:.4}));
const hd=[];for(let i=0;i<161;i++){hd.push([]);for(let j=0;j<161;j++)hd[i].push(H(cx-200+i*2.5,-200+j*2.5)/10)}
const gb=new C.Body({mass:0,material:mg});gb.addShape(new C.Heightfield(hd,{elementSize:.25}));gb.position.set((cx-200)/10,-20,0);W.addBody(gb);
const pb=new C.Body({mass:0,material:mg});pb.addShape(new C.Cylinder(.75,.75,22,14));pb.position.set(7.15,0,11);W.addBody(pb);

/* 骰子 */
const faces=[4,3,2,5,1,6],D=16;
function faceTex(n){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#fdfcfa';x.fillRect(0,0,128,128);x.fillStyle='#141414';for(const[i,j]of PIPS[n]){x.beginPath();x.arc(64+i*31,64+j*31,n===1?15:12,0,7);x.fill()}const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=8;return t}
const dm=faces.map(n=>new T.MeshStandardMaterial({map:faceTex(n),roughness:.95}));
const dg=new T.BoxGeometry(D,D,D,10,10,10);{const p=dg.attributes.position,n=dg.attributes.normal,r=2.4,k=D/2-r,v=new T.Vector3(),c=new T.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);c.copy(v).clampScalar(-k,k);v.sub(c);if(v.lengthSq()>0){v.normalize();n.setXYZ(i,v.x,v.y,v.z)}c.addScaledVector(v,r);p.setXYZ(i,c.x,c.y,c.z)}}
const dice=[0,1].map(()=>{const m=new T.Mesh(dg,dm);m.castShadow=m.receiveShadow=true;sc.add(m);
 const b=new C.Body({mass:.005,material:md,linearDamping:.12,angularDamping:.16,allowSleep:false});b.addShape(new C.Box(new C.Vec3(.8,.8,.8)));let tk=0;
 b.addEventListener('collide',e=>{const v=Math.abs(e.contact.getImpactVelocityAlongNormal());if(v>25&&performance.now()-tk>50){tk=performance.now();beep(900+Math.random()*500,.03,0,Math.min(.09,v/1500),'triangle')}});W.addBody(b);return{m,b}});
[[-.4,-1.05],[1.6,1.05]].forEach(([x,y],i)=>{const b=dice[i].b;b.position.set(x,y,H(x*10,y*10)/10+.95);b.quaternion.set(0,0,i?.2:-.12,1);b.quaternion.normalize()});
const AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
function top(b){let z=-2,k=0;AX.forEach((a,i)=>{const w=b.quaternion.vmult(new C.Vec3(...a));if(w.z>z){z=w.z;k=i}});return{n:faces[k],z}}
const inDish=b=>Math.hypot(b.position.x*10-cx,b.position.y*10)<58&&b.position.z>2;
let still=0,simT=0,grab=null,reading=false;
const spin=b=>{const g=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(6.2832*Math.random());b.quaternion.set(g(),g(),g(),g());b.quaternion.normalize()};

/* 玩法：靠近 → 隨機數字 → 擲骰 → 比大小 */
function approach(){on=false;target=RANDOM_MIN+Math.floor(Math.random()*(RANDOM_MAX-RANDOM_MIN+1));phase='idle';oled(String(target));beep(1180,.12);
 let w=0;for(let a=1;a<7;a++)for(let b=1;b<7;b++)w+=a+b>target;
 $('eq').innerHTML=`<span>? &gt; ${target}</span>`;say(`擲出大於 ${target} 才會亮，機會 ${Math.round(w/36*100)}%。`);ui()}
function start(){phase='roll';still=simT=0;on=false;$('eq').innerHTML=`<span>? &gt; ${target}</span>`;say('骰子滾動中');ui()}
function roll(){if(!target)approach();
 dice.forEach((d,i)=>{const b=d.b,y=(i?1.4:-1.4)+Math.random()-.5;spin(b);b.position.set(-4.2+Math.random()*.6,y,9+i*1.2);b.velocity.set(22+Math.random()*16,-y*8+(Math.random()-.5)*14,-20);b.angularVelocity.set((Math.random()-.5)*44,14+Math.random()*26,(Math.random()-.5)*30)});start()}
function step(){W.step(1/240);simT+=1/240;
 const q=dice.every(d=>d.b.velocity.norm()<1.2&&d.b.angularVelocity.norm()<1.2);still=q?still+1/240:0;
 if(q)for(const d of dice){d.b.velocity.scale(.9,d.b.velocity);d.b.angularVelocity.scale(.9,d.b.angularVelocity)}
 if(still>.18||simT>3){phase='read';ui()}}
async function read(){reading=true;say('鏡頭正在讀點數');await new Promise(r=>setTimeout(r,650));reading=false;if(phase!=='read')return;
 const out=dice.some(d=>!inDish(d.b)),tilt=dice.some(d=>top(d.b).z<.88);
 if(out||tilt){phase='idle';beep(220,.18);say(out?'骰子掉出底座了，再擲一次。':'骰子斜靠著，鏡頭看不清楚，再擲一次。');ui();return}
 const v=dice.map(d=>top(d.b).n),s=v[0]+v[1];on=s>target;phase='done';
 $('eq').innerHTML=`${die(v[0])}${die(v[1])}<span>${s} ${on?'&gt;':'≤'} ${target} ${on?'○':'×'}</span>`;
 say(on?`${s} 大於 ${target}，檯燈亮起。`:`${s} 沒有大於 ${target}，檯燈不亮。`);
 if(on){beep(660);beep(990,.16,.1)}else beep(260,.2);ui()}
function power(){if(phase==='roll'||phase==='read'||phase==='hold')return;powered=!powered;on=false;target=null;phase='idle';$('eq').innerHTML='<span>? &gt; ?</span>';oled('');beep(powered?520:300,.06);say(powered?'電源打開了，靠近檯燈開始玩。':'電源關掉了。');ui()}
const act=()=>{if($('act').disabled||phase==='hold')return;!powered?power():phase==='done'||!target?approach():roll()};
$('act').onclick=act;$('power').onclick=power;$('sound').onclick=()=>{sound=!sound;ui()};
addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.closest('button,a')&&scrollY<innerHeight/2){e.preventDefault();act()}});

/* 滑鼠與觸控 */
const ray=new T.Raycaster(),mp=new T.Vector2(),pl=new T.Plane(new T.Vector3(0,0,1),-85),hit=new T.Vector3();
const aim=e=>{const r=el.getBoundingClientRect();mp.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(mp,view==='eye'?eye:cam)};
const drag=e=>{if(!grab)return;aim(e);if(!ray.ray.intersectPlane(pl,hit))return;hit.x=Math.max(-140,Math.min(55,hit.x));hit.y=Math.max(-130,Math.min(130,hit.y));grab.t=[hit.x/10,hit.y/10];grab.p.push([performance.now(),...grab.t]);if(grab.p.length>6)grab.p.shift()};
el.addEventListener('pointerdown',e=>{goal=null;aim(e);const h=ray.intersectObjects([...lamp.children,...dice.map(d=>d.m)])[0];if(!h)return;
 if(sw.includes(h.object))return power();
 const d=dice.find(d=>d.m===h.object);if(!d||!powered||phase==='roll'||phase==='read')return;
 if(phase==='done'||!target)approach();grab={d,p:[],t:[d.b.position.x,d.b.position.y]};orb.enabled=false;phase='hold';drag(e);say('甩出去放手，把骰子丟進底座。')},true);
el.addEventListener('pointermove',drag);
const drop=()=>{if(!grab)return;const now=performance.now(),a=grab.p.find(q=>now-q[0]<120),z=grab.p[grab.p.length-1];let vx=0,vy=0;if(a&&z[0]>a[0]){const dt=(z[0]-a[0])/1000;vx=(z[1]-a[1])/dt;vy=(z[2]-a[2])/dt;const s=Math.hypot(vx,vy),k=s>70?70/s:1;vx*=k;vy*=k}
 for(const d of dice){const b=d.b;b.velocity.set(vx,vy,-10);b.angularVelocity.set(-vy*.5+(Math.random()-.5)*24,vx*.5+(Math.random()-.5)*24,(Math.random()-.5)*20)}grab=null;orb.enabled=view!=='eye';start()};
addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
function setView(v){view=v;orb.enabled=v!=='eye';for(const k of['all','dish','eye'])$('v-'+k).setAttribute('aria-pressed',k===v);if(V[v]){const t=new T.Vector3(...V[v][1]),p=new T.Vector3(...V[v][0]);p.sub(t).multiplyScalar(Math.max(1,Math.min(1.5,.82/cam.aspect))).add(t);goal=[p,t];if(calm)jump()}}
function jump(){cam.position.copy(goal[0]);orb.target.copy(goal[1]);goal=null}
for(const k of['all','dish','eye'])$('v-'+k).onclick=()=>setView(k);

let first=true;const ro=new ResizeObserver(()=>{const w=st.clientWidth,h=st.clientHeight;if(!w||!h)return;R.setSize(w,h,false);cam.aspect=eye.aspect=w/h;eye.fov=w<h?80:66;cam.updateProjectionMatrix();eye.updateProjectionMatrix();if(view!=='eye'){setView(view);if(goal&&first)jump();first=false}});ro.observe(st);
let seen=true;const io=new IntersectionObserver(e=>seen=e[e.length-1].isIntersecting);io.observe(st);
oled('');ui();$('msg').remove();

let pt=0,acc=0;const pv=new T.Vector3();
function draw(t){requestAnimationFrame(draw);const dt=Math.min(.25,(t-pt)/1000||0);pt=t;
 if(phase==='roll'){acc+=dt*.75;while(acc>1/240&&phase==='roll'){acc-=1/240;step()}}
 if(phase==='hold'&&grab){acc=0;dice.forEach((d,i)=>{const b=d.b,[x,y]=grab.t,o=d===grab.d?0:2.2;b.position.x+=(x-b.position.x)*.4;b.position.y+=(y+o-b.position.y)*.4;b.position.z+=(8.5-b.position.z)*.3;b.velocity.setZero();b.angularVelocity.setZero();const s=new C.Quaternion();s.setFromAxisAngle(new C.Vec3(.48,.6,.64),dt*(9+i*2));b.quaternion=s.mult(b.quaternion)})}
 if(phase==='read'&&!reading)read();
 if(!seen)return;
 for(const d of dice){d.m.position.set(d.b.position.x*10,d.b.position.y*10,d.b.position.z*10);d.m.quaternion.copy(d.b.quaternion)}
 const g0=on&&powered?1:0;cur+=(g0-cur)*(1-Math.exp(-dt*7));if(Math.abs(g0-cur)<.002)cur=g0;const g=cur;
 shadeM.color.setHex(0xf6f4f1).multiplyScalar(1-.5*g);shadeM.emissiveIntensity=g*2;lidM.emissiveIntensity=g*.4;down.intensity=g*1.5;glow.intensity=g*.6;hemi.intensity=.34-.12*g;key.intensity=.3-.18*g;
 if(goal){const k=1-Math.exp(-dt*5);cam.position.lerp(goal[0],k);orb.target.lerp(goal[1],k);if(cam.position.distanceTo(goal[0])<.5)goal=null}
 orb.update();
 const h=st.clientHeight,w=st.clientWidth;
 if(view==='eye'&&phase==='done')$('tags').innerHTML=dice.map(d=>{pv.copy(d.m.position).project(eye);const s=h*.115;return`<div class="tag" style="width:${s}px;height:${s}px;left:${(pv.x+1)*w/2}px;top:${(1-pv.y)*h/2}px"><span>${top(d.b).n} 點</span></div>`}).join('');else if($('tags').firstChild)$('tags').innerHTML='';
 R.render(sc,view==='eye'?eye:cam)}
requestAnimationFrame(draw);
}
if(!T||!C||!window.LAMP||!T.OrbitControls)$('msg').textContent='檯燈模型沒有載入成功，請重新整理一次。';
else boot();
}
