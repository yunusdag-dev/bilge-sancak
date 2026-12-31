/**
 * Sancakların kumaşı: oyunun kendi sancak desenleri (public/flags) üç boyutlu bir beze giydirilir, meşale ışığında dalgalanır.
 * Devinim döngülüdür: bütün dalgalar turda tam sayı kez geçer. Bkz. cek.mjs
 */
import * as T from 'three';

export const KARE = 48;
export const ALAN = { x: -0.02, w: 1.1, y: 0.07, h: 0.99 }; // karenin kapladığı yer; bez 1 × 0.667, gönder x = 0
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const tuval = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const ac = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };

const TW = 1536, TH = 1024;
/** Benekli, yumuşak leke dokusu (0..1) */
function leke(w, h, boy, kat = 4) {
  const c = tuval(w, h), x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
  for (let k = 0; k < kat; k++) {
    const s = tuval(Math.ceil((w / boy) * 2 ** k), Math.ceil((h / boy) * 2 ** k)), g = s.getContext('2d'), d = g.createImageData(s.width, s.height);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = rnd() * 255; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); x.globalAlpha = 0.5 / (k + 1); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, w, h);
  }
  return x.getImageData(0, 0, w, h).data;
}
const LEKE = leke(TW, TH, 260), INCE = leke(TW, TH, 26, 3);

/** ters: bez sahnede aynalanacaksa desen önceden aynalanır ki yazı düz okunsun. */
async function desen(id, ters) {
  const im = await ac(`/flags/${id}.${id === 'russia' ? 'png' : 'svg'}`);
  const c = tuval(TW, TH), x = c.getContext('2d', { willReadFrequently: true });
  if (ters) { x.translate(TW, 0); x.scale(-1, 1); }
  x.drawImage(im, 0, 0, TW, TH);
  if (ters && id === 'mamluk') { // çatal, uçkurun değil ucun tarafında kalır
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, TW, TH); x.drawImage(im, 0, 0, TW, TH);
  }
  const d = x.getImageData(0, 0, TW, TH), p = d.data;
  const renk = tuval(TW, TH), kabart = tuval(TW, TH), kb = kabart.getContext('2d').createImageData(TW, TH);
  const alfa = new Uint8Array(TW * TH); for (let i = 0; i < alfa.length; i++) alfa[i] = p[i * 4 + 3];
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
    const n = j * TW + i, o = n * 4;
    // Yıpranmış kenar: uçta ve altta bez birkaç iplik kısadır
    const uc = 5 + ((INCE[(j * TW + 40) * 4] - 90) / 9), alt = 4 + ((INCE[(60 * TW + i) * 4] - 90) / 14);
    let a = alfa[n]; if (TW - i < uc || TH - j < alt || j < alt - 2) a = 0;
    let [r, g, b] = [p[o], p[o + 1], p[o + 2]];
    // Boya ve kök renkler: ipeğin beyazı krem, boyası toktur
    const l = r * 0.3 + g * 0.59 + b * 0.11, beyaz = Math.min(r, g, b) / 255;
    const doy = 0.9; r = l + (r - l) * doy; g = l + (g - l) * doy; b = l + (b - l) * doy;
    r *= 0.95 - beyaz * 0.05; g *= 0.92 - beyaz * 0.09; b *= 0.88 - beyaz * 0.2;
    const kir = 0.8 + (LEKE[o] / 255) * 0.34, ip = 0.95 + ((i % 4 < 2) === (j % 4 < 2) ? 0.05 : 0) + (INCE[o] / 255 - 0.5) * 0.1;
    // Dikişli kenar: 26 piksellik kat, içinde iğne izi
    const e = Math.min(j, TH - j, TW - i), kat = e < 30 ? 0.86 : e < 34 ? 0.62 : 1, igne = Math.abs(e - 22) < 2 && (i + j) % 22 < 12 ? 1.35 : 1;
    const m = kir * ip * kat * igne;
    p[o] = Math.min(255, r * m); p[o + 1] = Math.min(255, g * m); p[o + 2] = Math.min(255, b * m); p[o + 3] = a;
    // Kabartı: dokuma, işlenmiş arma (rengi değişen yer kalkar), dikiş
    const arma = Math.abs(l - 128) * 0.15;
    kb.data[o] = kb.data[o + 1] = kb.data[o + 2] = 110 + ((i % 6 < 3) === (j % 6 < 3) ? 22 : 0) + INCE[o] * 0.18 + arma + (e < 30 ? 26 : 0) - (igne > 1 ? 30 : 0); kb.data[o + 3] = 255;
  }
  renk.getContext('2d').putImageData(d, 0, 0); kabart.getContext('2d').putImageData(kb, 0, 0);
  const doku = (cv, srgb) => Object.assign(new T.CanvasTexture(cv), { anisotropy: 16, colorSpace: srgb ? T.SRGBColorSpace : T.NoColorSpace });
  return [doku(renk, true), doku(kabart, false)];
}

const NX = 260, NY = 170;
const bez = new T.PlaneGeometry(1, 0.667, NX, NY);
const TAU = Math.PI * 2;
/** Bezin t anındaki (0..1) hâli. Gönderde sabittir, uca doğru salınır ve kendi ağırlığıyla sarkar. */
function dalga(t) {
  const P = bez.attributes.position, w = TAU * t;
  const z = (u, v) => {
    const g = u ** 0.85, uc = 0.35 + 0.65 * u;
    return g * (0.092 * Math.sin(TAU * (1.18 * u + 0.3 * v) - w * 2 + 0.4) * uc
      + 0.05 * Math.sin(TAU * (2.35 * u - 0.42 * v) - w * 3 + 1.9)
      + 0.017 * Math.sin(TAU * (4.3 * u + 0.75 * v) - w * 5 + 0.7) * (0.4 + v)
      + 0.05 * Math.sin(w + TAU * 0.35 * v) * u)
      // Üst bağdan çapraz inen ağırlık kıvrımları
      + 0.021 * Math.sin(TAU * (v * 2.6 - u * 2.1) + 0.6 * Math.sin(w)) * Math.exp(-u * 2.4) * Math.min(1, u * 9) * (0.3 + v);
  };
  for (let j = 0; j <= NY; j++) {
    const v = j / NY;
    let x = 0, on = z(0, v);
    for (let i = 0; i <= NX; i++) {
      const u = i / NX, n = j * (NX + 1) + i, zz = z(u, v);
      // Kumaş uzamaz: öne arkaya giden yol enden düşer
      if (i) { const dz = zz - on; x += Math.sqrt(Math.max(0.15, 1 - (dz * NX) ** 2)) / NX; }
      on = zz;
      const sark = -0.135 * u ** 1.45 - 0.02 * Math.sin(Math.PI * u) + 0.02 * Math.sin(w + 1) * u * u;
      const buz = 0.012 * Math.sin(TAU * (1.6 * u) - w * 2 + v * 2) * u;
      P.setXYZ(n, x * (1 - 0.03 * v * u) + v * 0.012 * u, -v * 0.667 * (1 - 0.035 * u) + sark + buz, zz);
    }
  }
  P.needsUpdate = true;
  bez.computeVertexNormals();
}

const sahne = new T.Scene();
const goz = new T.OrthographicCamera(ALAN.x, ALAN.x + ALAN.w, ALAN.y, ALAN.y - ALAN.h, 0.1, 10);
goz.position.z = 4;
const mese = new T.DirectionalLight('#ffe6c4', 4.1); mese.position.set(-1.9, 1.25, 1.35); mese.target.position.set(0.5, -0.35, 0);
mese.castShadow = true; mese.shadow.mapSize.set(4096, 4096); Object.assign(mese.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 6 }); mese.shadow.bias = -0.0006; mese.shadow.normalBias = 0.006; mese.shadow.radius = 14; mese.shadow.intensity = 0.42;
const ay = new T.DirectionalLight('#8fb0e6', 0.75); ay.position.set(2.2, 0.3, 0.9);
sahne.add(mese, mese.target, ay, new T.HemisphereLight('#f0dcc0', '#2a1a10', 0.5));
const cizer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
cizer.setClearColor(0, 0); cizer.shadowMap.enabled = true; cizer.shadowMap.type = T.VSMShadowMap; cizer.toneMapping = T.NoToneMapping;
document.body.append(cizer.domElement);
const ortu = new T.MeshPhysicalMaterial({ side: T.DoubleSide, roughness: 0.78, metalness: 0, sheen: 0.55, sheenRoughness: 0.5, bumpScale: 1.4, alphaTest: 0.5 });
const orgu = new T.Mesh(bez, ortu); orgu.castShadow = orgu.receiveShadow = true; sahne.add(orgu);

/** Gönder: budaklı koyu ağaç, çelik mızrak ucu, pirinç bilezik ve bezin bağlandığı kuşaklar. y = 0 bezin üst köşesidir. */
const gonder = new T.Group(); sahne.add(gonder);
const R = 0.0215;
{
  const c = tuval(64, 1024), x = c.getContext('2d'); x.fillStyle = '#54341d'; x.fillRect(0, 0, 64, 1024);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '20,10,4' : '150,100,58'},${0.05 + rnd() * 0.16})`; x.fillRect(rnd() * 64, rnd() * 1024, 1 + rnd() * 2, 60 + rnd() * 260); }
  const damar = Object.assign(new T.CanvasTexture(c), { colorSpace: T.SRGBColorSpace, wrapT: T.RepeatWrapping }); damar.repeat.set(1, 2);
  const ekle = (g, m, y) => { const o = new T.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; gonder.add(o); return o; };
  ekle(new T.CylinderGeometry(R, R * 1.08, 5, 40), new T.MeshStandardMaterial({ map: damar, roughness: 0.62 }), -2.43);
  const pirinc = new T.MeshPhysicalMaterial({ color: '#b98232', roughness: 0.36, metalness: 0.35, clearcoat: 0.5 }), celik = new T.MeshPhysicalMaterial({ color: '#a9aba8', roughness: 0.3, metalness: 0.3, clearcoat: 0.8 });
  const halka = (r, h, y) => ekle(new T.CylinderGeometry(r, r, h, 40), pirinc, y);
  halka(R * 1.35, 0.022, 0.075); halka(R * 1.75, 0.009, 0.091); halka(R * 1.75, 0.009, 0.06);
  ekle(new T.CylinderGeometry(R * 0.7, R * 1.1, 0.05, 30), celik, 0.118);
  const uc = ekle(new T.LatheGeometry([[0, 0], [0.012, 0.004], [0.028, 0.035], [0.03, 0.05], [0.021, 0.095], [0.009, 0.15], [0, 0.182]].map(([a, b]) => new T.Vector2(a, b)), 4), celik, 0.138); uc.material = Object.assign(celik.clone(), { flatShading: true }); uc.rotation.y = 0.5;
  for (const [y, h] of [[-0.02, 0.05], [-0.235, 0.034], [-0.43, 0.034], [-0.645, 0.05]]) { const k = ekle(new T.CylinderGeometry(R * 1.3, R * 1.3, h, 30), null, y); k.name = 'bag'; k.material = new T.MeshStandardMaterial({ roughness: 0.8 }); for (const s of [-0.3, 0.3]) { const i = ekle(new T.TorusGeometry(R * 1.34, 0.0022, 8, 40).rotateX(Math.PI / 2), pirinc, y + h * s); i.name = 'ip'; } }
}
const BAG = { ottoman: '#6d1016', habsburg: '#7c1f1a', mamluk: '#8a5a10', safavid: '#0f4a24', france: '#17275e', russia: '#6b1a1a' };
const yanlis = new Map();
window.hazirla = async (id, ters) => {
  const [r, k] = yanlis.get(id + ters) ?? yanlis.set(id + ters, await desen(id, ters)).get(id + ters);
  ortu.map = r; ortu.bumpMap = k; ortu.sheenColor.set(BAG[id]).lerp(new T.Color('#fff2dc'), 0.35); ortu.needsUpdate = true;
  gonder.children.forEach((o) => { if (o.name === 'bag') o.material.color.set(BAG[id]); });
  return true;
};
const boy = (w, h) => { cizer.setPixelRatio(1); cizer.setSize(w, h); };
/** Tek kare bez (gönder yok): w × h piksel */
window.kare = (i, w, h) => { boy(w, h); Object.assign(goz, { left: ALAN.x, right: ALAN.x + ALAN.w, top: ALAN.y, bottom: ALAN.y - ALAN.h }); goz.updateProjectionMatrix(); gonder.visible = false; orgu.visible = true; dalga(i / KARE); cizer.render(sahne, goz); return cizer.domElement.toDataURL('image/png'); };
/** Yalnız gönder, bezin gölgesi üstünde: x −0.05..0.05, y 0.34..−(boy−0.34) */
window.direk = (w, h) => { boy(w, h); const g = 0.1, b = (g * h) / w; Object.assign(goz, { left: -g / 2, right: g / 2, top: 0.34, bottom: 0.34 - b }); goz.updateProjectionMatrix(); gonder.visible = true; orgu.visible = false; cizer.render(sahne, goz); return cizer.domElement.toDataURL('image/png'); };
/** Gönderli sancak: haritadaki resim ve önizleme */
window.butun = (i, w, h, alan) => { boy(w, h); Object.assign(goz, { left: alan[0], right: alan[1], top: alan[2], bottom: alan[3] }); goz.updateProjectionMatrix(); gonder.visible = orgu.visible = true; dalga(i / KARE); cizer.render(sahne, goz); return cizer.domElement.toDataURL('image/png'); };
window.hazir = true;
