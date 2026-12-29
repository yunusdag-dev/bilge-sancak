// Yapay zekânın haritaya yazdığı anlamsız harfleri siler (iki resimde de), piyonları altı devletin yerine koyar. Ölçüler kaynak pikseli.
const ORTAK=[[[131,1057],[144,1057],[144,1066],[131,1066]],[[78,1084],[89,1084],[89,1094],[78,1094]],[[169,1083],[178,1083],[178,1093],[169,1093]],
 [[693,1095],[754,1095],[754,1118],[693,1118]],[[566,1016],[594,1016],[594,1024],[566,1024]],[[453,1012],[462,1012],[462,1021],[453,1021]]];
const YAZI={
 baykus:[...ORTAK,[[330,1013],[380,1017],[412,1025.5],[464,1027],[464,1039],[380,1034],[330,1025]],[[238,869],[276,869],[276,885],[238,885]],[[10,897],[45,896],[60,891],[60,899],[45,906],[10,914]],[[76,895],[105,895],[105,903],[76,903]],[[82,906],[124,908],[124,919],[82,917]],[[16,949],[42,949],[42,958],[16,958]],[[0,994],[21,994],[21,1003],[0,1003]],
  [[679,949],[692,951],[744,994],[738,1001]],[[566,1091],[576,1089],[604,1118],[598,1122],[588,1118]]],
 menu:[...ORTAK,[[330,1013],[380,1017],[412,1025.5],[464,1027],[464,1039],[380,1036],[330,1025]],[[516,973],[528,973],[528,994],[516,994]],[[706,963],[716,963],[750,993],[743,999]],[[576,1098],[588,1098],[604,1115],[597,1119]]]};
const iceride=(p,x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c};
const tuval=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';return [c,g]};
async function temizle(src,tur){const W=756,H=1344;const [c,g]=tuval(W,H);g.drawImage(src,0,0,W,H);const im=g.getImageData(0,0,W,H),d=im.data;const [b,q]=tuval(W,H);q.filter='blur(5px)';q.drawImage(c,0,0);const B=q.getImageData(0,0,W,H).data;const L=(a,i)=>.3*a[i]+.59*a[i+1]+.11*a[i+2];
 const hole=new Uint8Array(W*H);
 for(const p of YAZI[tur]){const xs=p.map(v=>v[0]),ys=p.map(v=>v[1]);for(let y=Math.floor(Math.min(...ys));y<=Math.max(...ys);y++)for(let x=Math.max(0,Math.floor(Math.min(...xs)));x<=Math.max(...xs);x++){if(!iceride(p,x+.5,y+.5))continue;const i=y*W+x;if(L(d,i*4)<L(B,i*4)-2.5)for(let a=-1;a<=1;a++)for(let e=-1;e<=1;e++){const X=x+a,Y=y+e;if(X>=0&&iceride(p,X+.5,Y+.5))hole[Y*W+X]=1}}}
 // çevresinden yumuşak doldur, üstüne kâğıdın pürüzünü koy
 const idx=[];for(let i=0;i<hole.length;i++)if(hole[i])idx.push(i);const F=new Float32Array(W*H*3);for(let i=0;i<W*H;i++)for(let k=0;k<3;k++)F[i*3+k]=hole[i]?B[i*4+k]+3:d[i*4+k];
 for(let n=0;n<220;n++)for(const i of idx)for(let k=0;k<3;k++){const l=i%W?i-1:i+1,r=(i+1)%W?i+1:i-1;F[i*3+k]=(F[l*3+k]+F[r*3+k]+F[(i-W)*3+k]+F[(i+W)*3+k])/4}
 for(const i of idx){const t=(Math.random()-.5)*5;for(let k=0;k<3;k++)d[i*4+k]=F[i*3+k]+t}
 if(tur==='baykus'){sil(d,W,H,[48,890,87,951]);sil(d,W,H,[114,932,151,993],{dik:45,x0:84,x1:169})}
 g.putImageData(im,0,0);return c}
// Bir dikdörtgeni çevresindeki örneklerden parça parça doldurur (örnek tabanlı onarım)
function sil(d,W,H,[x0,y0,x1,y1],dar){const R=4,known=new Uint8Array(W*H).fill(1);for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)known[y*W+x]=0;let left=(x1-x0)*(y1-y0);
 const sx0=dar?dar.x0:Math.max(R,x0-70),sx1=dar?dar.x1:x1+60,dy2=dar?dar.dik:.6,sy0=y0-45,sy1=y1+40;const orig=known.slice();
 while(left>0){let best=-1,bx=0,by=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){if(known[y*W+x])continue;let n=0,e=0,m=0,mm=0;for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++){const i=(y+a)*W+x+b;if(known[i]){n++;const l=d[i*4]+d[i*4+1]+d[i*4+2];m+=l;mm+=l*l}}if(!n)continue;e=Math.sqrt(Math.max(0,mm/n-(m/n)**2));const s=n*(1+e/40);if(s>best){best=s;bx=x;by=y}}
  let ms=1e18,mx=0,my=0;for(let y=sy0;y<sy1;y++)for(let x=sx0;x<sx1;x++){let s=(x-bx)**2*.3+(y-by)**2*dy2,ok=true;for(let a=-R;a<=R&&ok;a++)for(let b=-R;b<=R;b++){const j=((y+a)*W+x+b);if(!orig[j]){ok=false;break}const i=((by+a)*W+bx+b);if(!known[i])continue;const p=i*4,q=j*4;s+=(d[p]-d[q])**2+(d[p+1]-d[q+1])**2+(d[p+2]-d[q+2])**2;if(s>ms){ok=false;break}}if(ok&&s<ms){ms=s;mx=x;my=y}}
  for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++){const i=(by+a)*W+bx+b;if(known[i])continue;const j=(my+a)*W+mx+b;for(let k=0;k<3;k++)d[i*4+k]=d[j*4+k];known[i]=1;left--}}}
// Türkiye'deki piyonun kesilmiş hâli (kaynak pikseli) ve yeni yerleri: [taban ortası x, taban y, boy çarpanı]
const PIYON={x:504,y:937,w:36,h:60,orta:522.2,taban:993.5};const YER=[[494,1088,1.12],[701,1040,1.05],[662,917,.93]];
function piyonlar(g,src,K){const Q=6;const [m,q]=tuval(PIYON.w*Q,PIYON.h*Q);q.scale(Q,Q);q.translate(-PIYON.x,-PIYON.y);const X=v=>380+v/4,Y=v=>840+v/4;q.filter=`blur(${.45*Q}px)`;q.beginPath();q.arc(X(572),Y(426),6.7,0,7);q.fill();q.beginPath();q.ellipse(X(575),Y(460),6,2.2,0,0,7);q.fill();q.beginPath();[[558,460],[592,460],[597,505],[606,540],[618,566],[522,566],[535,540],[549,505]].forEach(([a,b],i)=>q[i?'lineTo':'moveTo'](X(a),Y(b)));q.fill();q.beginPath();q.ellipse(X(568.5),Y(577),14.4,4.4,0,0,7);q.fill();q.beginPath();q.ellipse(X(568.5),Y(599),14.7,5,0,0,7);q.fill();q.fillRect(X(511),Y(577),28.8,5.5);
 q.filter='none';q.globalCompositeOperation='source-in';q.drawImage(src,0,0);
 for(const [x,y,s] of YER){g.save();g.filter=`blur(${2.2*K}px)`;g.fillStyle='rgba(46,28,14,.5)';g.beginPath();g.ellipse((x+3*s)*K,(y-3*s)*K,17*s*K,6*s*K,0,0,7);g.fill();g.filter='none';g.drawImage(m,(x-(PIYON.orta-PIYON.x)*s)*K,(y-(PIYON.taban-PIYON.y)*s)*K,PIYON.w*s*K,PIYON.h*s*K);g.restore()}}
async function baykusResmi(K=2){const im=new Image();im.src='/baykus-kaynak.jpg';await im.decode();const t=await temizle(im,'baykus');const [c,g]=tuval(756*K,1344*K);g.drawImage(t,0,0,c.width,c.height);piyonlar(g,im,K);return c}
