import {THREE,rnd,load,loadFont,words,figure,glyph} from './lib.js';
const Q=new URLSearchParams(location.search),stop=Q.get('stop')||'first',W=innerWidth,H=innerHeight,phone=W<700;
const INK={red:['#dd2418','#d3190f'],blue:['#1f3fd6','#1735c4']}[Q.get('ink')||'red'];
document.documentElement.style.setProperty('--field',INK[1]);document.body.className=stop+(phone?' phone':'');
const A='/design/concepts/c/assets/';
const [font,man,empty,map]=await Promise.all([loadFont('Caprasimo',A+'caprasimo.ttf'),load(A+'saharsh.png'),load(A+'empty.png'),fetch(A+'map.json').then(r=>r.json())]);
const R=new THREE.WebGLRenderer({canvas:document.getElementById('scene'),antialias:true});R.setPixelRatio(1.6);R.setSize(W,H);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.toneMapping=THREE.NoToneMapping;
const S=new THREE.Scene();S.background=new THREE.Color(INK[1]);
// 1 unit = 100 px at z = 0
const HU=H/100,cam=new THREE.PerspectiveCamera(20,W/H,1,100),D=HU/2/Math.tan(Math.PI/18);cam.position.set(0,0,D);
const X=x=>(x-W/2)/100,Y=y=>(H/2-y)/100;
const key=new THREE.DirectionalLight('#fff3e6',2.75);key.position.set(-10,8,13);key.target.position.set(0,-1,0);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-11,right:11,top:8,bottom:-8,near:1,far:50});key.shadow.bias=-.0006;key.shadow.normalBias=.03;key.shadow.radius=5;
const hemi=new THREE.HemisphereLight('#ffffff',INK[0],1.0);S.add(key,key.target,hemi);
// felt: short fibres
const F=document.createElement('canvas');F.width=F.height=512;{const x=F.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,512,512);for(let i=0;i<26000;i++){const a=rnd()*6.28,l=3+rnd()*7,px=rnd()*512,py=rnd()*512,v=rnd()*255|0;x.strokeStyle='rgba('+v+','+v+','+v+',.5)';x.lineWidth=.8+rnd()*.7;for(const ox of[0,-512])for(const oy of[0,-512]){if(px+ox<-12&&ox||py+oy<-12&&oy)continue;x.beginPath();x.moveTo(px+ox,py+oy);x.lineTo(px+ox+Math.cos(a)*l,py+oy+Math.sin(a)*l);x.stroke()}}}
const fib=new THREE.CanvasTexture(F);fib.wrapS=fib.wrapT=THREE.RepeatWrapping;fib.repeat.set(.95,.95);fib.anisotropy=8;
const base=new THREE.Color(INK[0]);
const felt=k=>new THREE.MeshPhysicalMaterial({color:base.clone().multiplyScalar(k),roughness:1,bumpMap:fib,bumpScale:1.9,sheen:1,sheenRoughness:.5,sheenColor:base.clone().lerp(new THREE.Color('#fff'),.35).multiplyScalar(.34)});
const MAT=[.8,.93,1.02,1.12].map(felt);
// a few shells of hair round each letter give the soft edge
const hair=[1,2,3].map(i=>{const m=felt(1.05);m.alphaMap=fib;m.alphaToCoverage=true;m.alphaTest=.46+i*.05;m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position+normal*'+(i*.0065).toFixed(4)+';')};m.customProgramCacheKey=()=>'h'+i;return m});
const G={};const letter=(ch,size,depth=.34)=>G[ch+size+depth]??=glyph(font,ch,size,depth,Math.min(.13,size*.055));
function put(ch,size,p,r=[0,0,0],k,depth){const g=letter(ch,size,depth),o=new THREE.Group(),m=new THREE.Mesh(g.geo,MAT[k??(rnd()*4|0)]);m.castShadow=m.receiveShadow=true;o.add(m);if(!Q.has('bald'))for(const h of hair){const s=new THREE.Mesh(g.geo,h);s.receiveShadow=true;o.add(s)}o.position.set(...p);o.rotation.set(...r);S.add(o);return o}
// The heap: sheets of letters one behind the other; in each sheet letters are dropped until they touch.
function heap(z,top,{size=[1.6,2.6],n=60,from=-W/200-1.5,to=W/200+1.5,bottom=-HU/2-1.2}={}){const c=.05,gw=Math.ceil((to-from)/c),gh=Math.ceil((HU+3)/c),grid=new Uint8Array(gw*gh),abc='SORRYWELATEABCDGHKMNPQSUVXYZEERAOTS&?!2';
  const cv=new OffscreenCanvas(160,160),x=cv.getContext('2d',{willReadFrequently:true});
  for(let q=0,miss=0;q<n&&miss<14;q++){let best;const S5=Math.round((size[0]+rnd()*(size[1]-size[0]))*5)/5;
    for(let t=0;t<9;t++){const ch=abc[rnd()*abc.length|0],a=(rnd()-.5)*(rnd()<.3?6.2:1.9),g=letter(ch,S5);x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,160,160);x.translate(80,80);x.scale(1/c,-1/c);x.rotate(a);x.beginPath();for(const s of g.poly)for(const l of[s.o,...s.h]){l.forEach((p,i)=>x[i?'lineTo':'moveTo'](p.x-g.cx,p.y-g.cy));x.closePath()}x.fill('evenodd');x.lineWidth=.06;x.stroke();
      const d=x.getImageData(0,0,160,160).data,cells=[];let up=0;for(let j=0;j<160;j++)for(let i=0;i<160;i++)if(d[(j*160+i)*4+3]>90){cells.push(i-80,80-j);up=Math.max(up,80-j)}
      const gx=(rnd()*gw)|0;let y=gh-1;const hit=y=>{for(let i=0;i<cells.length;i+=2){const X=gx+cells[i],Yy=y+cells[i+1];if(Yy<0)return true;if(X<0||X>=gw||Yy>=gh)continue;if(grid[Yy*gw+X])return true}return false};
      while(y>-20&&!hit(y-1))y--;const wx=from+gx*c,wy=bottom+y*c,o=wy+up*c-top(wx);if(!best||o<best.o)best={ch,a,gx,y,wx,wy,s:S5,cells,o}}
    if(best.o>0){miss++;continue}
    for(let i=0;i<best.cells.length;i+=2){const X=best.gx+best.cells[i],Yy=best.y+best.cells[i+1];if(X>=0&&X<gw&&Yy>=0&&Yy<gh)grid[Yy*gw+X]=1}
    put(best.ch,best.s,[best.wx,best.wy,z+(rnd()-.5)*.1],[(rnd()-.5)*.22,(rnd()-.5)*.22,best.a])}}
const wall=new THREE.Mesh(new THREE.PlaneGeometry(60,40),new THREE.MeshStandardMaterial({color:INK[1],roughness:1}));wall.position.z=-3.4;wall.receiveShadow=true;S.add(wall);
const dip=(xs,hi,lo,w=1.5)=>x=>hi-(hi-lo)*Math.max(...xs.map(c=>Math.exp(-(((x-X(c))/w)**4))));   // the heap is lower in front of a chest
const L=['SORRY','WE’RE','LATE'],full=words(L,{face:'Caprasimo',ink:INK[0],lh:.92,upto:stop==='first'?13:99});
// place a figure by the pixel where the top of the head (photo y = 215) should be; s = window pixels per photo pixel
const stand=(t,x,headY,s,z,rot)=>{const k=(D-z)/D,f=figure(t,map.pts,full,s/100*k);f.position.set((x-W/2)/100*k,(H/2-headY-210*s)/100*k,z);f.rotation.z=rot;S.add(f);
  const sh=new THREE.Mesh(new THREE.PlaneGeometry(200,330),new THREE.ShadowMaterial({color:'#3a0a10',opacity:.34}));sh.position.set(42,-190,2);sh.renderOrder=3;sh.receiveShadow=true;f.add(sh);return f};
if(stop==='first'){
  if(!phone){
    heap(-2.5,x=>.1+.5*Math.sin(x*1.1+1),{size:[1.8,2.6]});heap(-1.75,x=>-.6+.35*Math.sin(x*1.7),{size:[1.8,2.8]});
    stand(empty,232,182,1.12,-1.0,.05);stand(empty,1186,176,1.14,-1.0,-.045);stand(man,704,178,1.24,-.35,0);
    heap(.35,dip([232,704,1186],-1.5,-2.35),{size:[1.6,2.6]});heap(1.15,dip([704],-2.5,-2.75,2.6),{size:[2.2,3.2]});
    // the E everybody is waiting for
    put('E',.86,[X(316),Y(652),.9],[.25,-.5,.4],3,.2);put('E',.98,[X(806),Y(690),1.3],[.3,-.5,-.36],3,.22);put('E',.86,[X(1262),Y(640),.9],[-.2,.45,.3],3,.2);
  }else{
    heap(-2.5,x=>.2+.3*Math.sin(x*2),{size:[1.1,1.7]});heap(-1.75,x=>-.5,{size:[1.2,1.8]});
    stand(empty,20,300,.8,-1,.06);stand(empty,384,306,.8,-1,-.07);stand(man,200,262,1.0,-.35,0);
    heap(.35,dip([200],-1.2,-2.55,1.25),{size:[1.0,1.5]});heap(1.15,x=>-2.75,{size:[1.4,1.9]});
    put('E',.74,[X(286),Y(668),1.2],[.3,-.55,-.42],3,.18);
  }
}else{
  // the words at full size, one letter as tall as a person
  const rows=[['SORRY',4.05],['WE’RE',3.95],['LATE',4.3]];rows.forEach(([t,s],r)=>{const gs=[...t].map(c=>letter(c,s,.7)),gap=.05,w=gs.reduce((a,g)=>a+g.w+gap,-gap);let x=-w/2;[...t].forEach((c,i)=>{const g=gs[i];put(c,s,[x+g.w/2,[3.05,-.05,-3.2][r]+(c==='’'?1.0:0)+(rnd()-.5)*.16,-2.4+r*.12],[(rnd()-.5)*.06,(rnd()-.5)*.14,(rnd()-.5)*.09],1+(rnd()*2|0),.7);x+=g.w+gap})});
  stand(empty,205,330,1.02,-.5,.07);stand(empty,1240,322,1.02,-.5,-.06);stand(man,724,196,1.36,.2,0);
  heap(1.0,x=>-3.9+.2*Math.sin(x),{size:[1.4,2.2]});
}
R.render(S,cam);console.log('calls',R.info.render.calls,'tris',R.info.render.triangles);window.__ready=true;
