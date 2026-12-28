// Parçalar kullanıcının kendi armasından; kalkan yeni, kenarlıksız.
const W=1024;
function kes(im,poly,key,solid){const mk=()=>{const c=document.createElement('canvas');c.width=c.height=W;return c};
 const c=mk(),x=c.getContext('2d');const yol=(g,p)=>{g.beginPath();p.forEach(([a,b],i)=>g[i?'lineTo':'moveTo']((a+520)/2,(b+170)/2));g.closePath()};
 yol(x,poly);x.save();x.clip();x.drawImage(im,0,0);x.restore();if(!key)return c;
 const D=x.getImageData(0,0,W,W),d=D.data,N=W*W,A=new Float32Array(N);
 for(let i=0;i<N;i++){const [r,g,b]=[d[i*4],d[i*4+1],d[i*4+2]],red=(r-g)/(r+20),blue=(b-r)/(b+20),l=(r+g+b)/3;
  let a=Math.min(1,1-(red-.40)/.14,1-(blue+.12)/.16);if(l<60&&red>.3)a=Math.min(a,(l-20)/40);A[i]=Math.max(0,a)*d[i*4+3]/255}
 if(solid){const m=mk(),g=m.getContext('2d');yol(g,solid);g.fill();const M=g.getImageData(0,0,W,W).data;for(let i=0;i<N;i++)A[i]=Math.max(A[i],M[i*4+3]/255)}
 // dışarıdan ulaşılamayan boşluklar parçanın içidir: doldur
 const dis=new Uint8Array(N),q=[0];dis[0]=1;while(q.length){const i=q.pop(),X=i%W;for(const j of [X?i-1:-1,X<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<N&&!dis[j]&&A[j]<.6){dis[j]=1;q.push(j)}}
 for(let i=0;i<N;i++)if(!dis[i])A[i]=1;
 // küçük kopuk kırıntıları at
 const et=new Int32Array(N);let n=0;const boy=[0];for(let s=0;s<N;s++)if(A[s]>.5&&!et[s]){et[s]=++n;boy[n]=0;const p=[s];while(p.length){const i=p.pop();boy[n]++;for(const j of [i-1,i+1,i-W,i+W])if(j>=0&&j<N&&A[j]>.5&&!et[j]){et[j]=n;p.push(j)}}}
 const T=boy.indexOf(Math.max(...boy));
 for(let i=0;i<N;i++){let a=A[i];if(et[i]!==T&&!(et[i]===0&&[i-1,i+1,i-W,i+W].some(j=>et[j]===T)))a=0;d[i*4+3]=255*a}
 x.putImageData(D,0,0);return c}
// asker: arka planı zaten saydam; taca ve kalkana değen yerler çizgiyle ayrılır
async function parcalar(src){const im=new Image();im.src=src;await im.decode();return{
 baykus:kes(im,[[428,424],[455,448],[480,446],[505,444],[530,446],[552,448],[582,424],[578,470],[572,500],[580,528],[594,560],[600,600],[596,640],[572,682],[555,692],[558,747],[530,754],[505,765],[480,754],[450,747],[454,692],[438,672],[414,632],[409,590],[416,555],[430,528],[438,500],[430,470]],true),
 tac:kes(im,[[222,152],[262,160],[330,105],[420,105],[500,15],[590,105],[680,105],[745,160],[784,152],[770,300],[745,362],[738,367],[680,352],[600,343],[500,339],[400,343],[330,352],[270,364],[250,300]],false),
 kilic:kes(im,[[124,545],[140,530],[200,533],[214,580],[320,700],[385,632],[420,640],[441,690],[438,704],[480,800],[560,745],[650,650],[760,600],[870,550],[872,640],[830,760],[740,900],[610,1000],[800,1290],[760,1300],[500,1070],[330,1290],[240,1300],[270,1150],[340,1060],[330,960],[200,880],[185,815],[260,760],[150,625]],true,[[172,612],[208,588],[312,696],[268,742]]),
 sol:kes(im,[[-50,10],[150,10],[150,160],[162,162],[175.3,176.7],[212,134.7],[242,83.3],[275.3,23.3],[286.7,26.7],[279.3,76.7],[253.3,115.3],[231.3,140.7],[208.7,163.3],[195.3,180.7],[203.3,210],[178,290],[188.7,330],[173.3,383.3],[190,398],[186.7,410],[131.3,411.3],[128.7,383.3],[56.7,383.3],[23.3,403.3],[13.3,424.7],[-16.7,432.7],[-19.3,418],[-50,410]],false),
 sag:kes(im,[[1090.7,10],[857.3,10],[854,130],[849.3,158],[836,170.7],[804,138.7],[777.3,110.7],[707.3,42],[696,42],[700,59.3],[757.3,120],[774.7,137.3],[796.7,159.3],[812.7,178],[804,206],[844,218],[850.7,250],[836,276.7],[818.7,343.3],[840.7,356.7],[839.3,386.7],[814.7,398],[814.7,408.7],[869.3,410],[872,383.3],[970.7,383.3],[992,410],[994,426.7],[1022.7,434],[1025.3,420.7],[1054,383.3],[1090.7,370]],false)}}

const SEKIL={
 klasik:{yol:'M512 214C612 256 736 268 862 250C896 560 838 842 512 1018C186 842 128 560 162 250C288 268 412 256 512 214Z',ayak:[232,258]},
 sancak:{yol:'M150 236H874V990C780 960 640 900 512 850C384 900 244 960 150 990Z',ayak:[232,240]},
 yuvarlak:{yol:'M512 236A392 392 0 0 1 904 628A392 392 0 0 1 512 1020A392 392 0 0 1 120 628A392 392 0 0 1 512 236Z',ayak:[222,352]},
 kivrim:{yol:'M512 230C590 270 660 268 730 226C780 262 836 270 896 262C842 360 846 440 872 540C912 740 760 900 512 1022C264 900 112 740 152 540C178 440 182 360 128 262C188 270 244 262 294 226C364 268 434 270 512 230Z',ayak:[222,262]},
 fransiz:{yol:'M150 236H874V800Q874 912 760 912H640Q548 920 512 1020Q476 920 384 912H264Q150 912 150 800Z',ayak:[232,240]},
 damla:{yol:'M512 214C640 214 770 226 868 262C900 420 850 640 740 800C660 915 580 985 512 1030C444 985 364 915 284 800C174 640 124 420 156 262C254 226 384 214 512 214Z',ayak:[232,250]}};
const RENK={
 'zumrut-mor':[['#19d68c','#00a866','#006b45'],['#9a5cff','#6d22e8','#430da3']],
 'turkuaz-gece':[['#22dfe0','#00aebb','#00707f'],['#3d56c9','#1c2f94','#0d1a5e']],
 'bordo-siyah':[['#d8264c','#a30f35','#650520'],['#4a4f63','#262a38','#11131b']],
 'mor-fusya':[['#8d4bff','#5f1fd6','#3a0c92'],['#ff4fa8','#e0187f','#980a55']],
 'turuncu-lacivert':[['#ff9a2e','#f26a0a','#b33f00'],['#2f5bd0','#14348f','#091c57']],
 'petrol-bordo':[['#1c9a94','#0a6b6d','#044246'],['#c92a4e','#971236','#5c041d']]};
function cekirdek(g,P,golge=1,ayak=[232,258]){const koy=(c,k,cx,cy,x,y)=>{g.save();g.shadowColor='rgba(10,0,20,.6)';g.shadowBlur=22*golge;g.shadowOffsetY=10*golge;g.imageSmoothingQuality='high';g.translate(x,y);g.scale(k,k);g.drawImage(c,-cx,-cy);g.restore()};
 koy(P.kilic,1.52,509,540,512,622);koy(P.baykus,1.86,512,385,512,428);koy(P.tac,1.34,511.5,262,512,276);
 koy(P.sol,1.24,302,295,ayak[0],ayak[1]);koy(P.sag,1.24,721.5,295,1024-ayak[0],ayak[1])}
function boya(g,[A,B],koyu=0){const k=(x0,[a,b,c])=>{const G=g.createRadialGradient(512,470,60,512,560,620);G.addColorStop(0,a);G.addColorStop(.5,b);G.addColorStop(1,c);g.fillStyle=koyu?c:G;g.fillRect(x0,-600,x0<512?512+600:1112,2300)};k(-600,A);k(512,B)}
function kalkan(g,sekil,renk){g.save();g.clip(new Path2D(sekil.yol));boya(g,renk);g.restore()}
