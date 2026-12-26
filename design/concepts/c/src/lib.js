// Shared by the block-outs of concepts b and c: a person or an empty shirt with words printed through the measured map.
import * as THREE from 'three';
import {TTFLoader} from 'three/examples/jsm/loaders/TTFLoader.js';
import {Font} from 'three/examples/jsm/loaders/FontLoader.js';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export {THREE};
export const PH=[546,850];
export const rnd=(s=>()=>((s=Math.imul(s^s>>>15,s|1),s^=s+Math.imul(s^s>>>7,s|61),(s^s>>>14)>>>0)/4294967296))(20261226);
export const load=async u=>{const t=await new THREE.TextureLoader().loadAsync(u);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;return t};
export const loadFont=async(name,url)=>{const f=new FontFace(name,'url('+url+')');await f.load();document.fonts.add(f);return new Font(await new TTFLoader().loadAsync(url))};
// 12 x 15 inches of cloth, white where there is no ink: it is multiplied into the photo.
export function words(lines,{face,ink,lh=.98,flat=false,max=1,upto=1e9}={}){const u=100,c=document.createElement('canvas');c.width=12*u;c.height=15*u;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  x.font='100px '+face;const w=Math.max(...lines.map(l=>x.measureText(l).width)),z=Math.min(c.width*.97/w*100,1500*max/lines.length/lh);x.font=z+'px '+face;x.fillStyle=ink;x.textBaseline='alphabetic';let n=0;
  lines.forEach((l,i)=>{const W=x.measureText(l).width,t=l.slice(0,Math.max(0,upto-n));n+=l.length;x.save();if(!flat){x.shadowColor='rgba(30,20,60,.45)';x.shadowBlur=7;x.shadowOffsetY=4}x.fillText(t,(c.width-W)/2,z*(.80+i*lh));x.restore()});
  c.size=z;return c}
export function printMesh(pts,canvas){const g=new THREE.PlaneGeometry(1,1,32,40),p=g.attributes.position;pts.forEach(([x,y],i)=>p.setXYZ(i,x-PH[0]/2,PH[1]/2-y,0));p.needsUpdate=true;g.computeBoundingSphere();
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  return new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false,blending:THREE.CustomBlending,blendSrc:THREE.DstColorFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor}))}
// scale: scene units per photo pixel; the origin is the middle of the photo.
export function figure(tex,pts,canvas,scale,{tint='#fff'}={}){const G=new THREE.Group(),m=new THREE.Mesh(new THREE.PlaneGeometry(...PH),new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.02,toneMapped:false,color:tint}));
  m.castShadow=true;m.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:tex,alphaTest:.5});G.add(m);m.renderOrder=1;if(canvas){const q=printMesh(pts,canvas);q.position.z=1;q.renderOrder=2;G.add(q)}G.scale.setScalar(scale);return G}
export function glyph(font,ch,size,depth,bevel,seg=5,curve=7){const shapes=font.generateShapes(ch,size),g=new THREE.ExtrudeGeometry(shapes,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel*.8,bevelOffset:-bevel*.5,bevelSegments:seg,curveSegments:curve});
  g.computeBoundingBox();const b=g.boundingBox,cx=(b.min.x+b.max.x)/2,cy=(b.min.y+b.max.y)/2;g.translate(-cx,-cy,-depth/2);g.deleteAttribute('uv');g.deleteAttribute('normal');const m=mergeVertices(g,size*1e-4);m.computeVertexNormals();
  const p=m.attributes.position,uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)+p.getZ(i)*.7;uv[i*2+1]=p.getY(i)+p.getZ(i)*.7}m.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return {geo:m,w:b.max.x-b.min.x,h:b.max.y-b.min.y,poly:shapes.map(s=>({o:s.getPoints(6),h:s.holes.map(h=>h.getPoints(6))})),cx,cy}}
