/**
 * Hava: gidişat iyiyken güneş açar, kötüyken bulut çöker, yağmur başlar, uzakta şimşek çakar.
 * Hepsi zaten çalışan son görüntü katmanında, tek geçişte yapılır; yeni bir çizim turu eklemez. Performans modunda yoktur.
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Effect } from 'postprocessing';
import { Uniform, Vector2, type DirectionalLight, type HemisphereLight } from 'three';
import type { MapTheme } from '../themes/mapThemes';
import { flash } from './flash';
import { RAIN_AT, STORM_AT } from './mood';
import { tide } from './Water';

const FRAG = /* glsl */ `
uniform float uMood; uniform float uPaper; uniform float uRain; uniform float uFlash; uniform float uClock; uniform vec2 uSize;
float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float drops(vec2 uv, float cells, float speed, float seed) {
  vec2 p = vec2(uv.x * uSize.x / uSize.y + uv.y * .13, uv.y) * cells;
  p.y *= .11;
  float lane = floor(p.x);
  p.y += uClock * speed + grain(vec2(lane, seed)) * 17.;
  vec2 cell = vec2(lane, floor(p.y));
  float on = step(.62, grain(cell + seed));
  float x = abs(fract(p.x) - .5 - (grain(cell + seed * 2.) - .5) * .6);
  float y = fract(p.y);
  return on * smoothstep(.09, .0, x) * smoothstep(.0, .25, y) * smoothstep(.62, .3, y);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float bad = max(0., -uMood), good = max(0., uMood);
  float l = dot(c, vec3(.3, .59, .11));
  c = mix(c, vec3(l), bad * .34);
  c *= mix(vec3(1.), vec3(.5, .6, .78), bad * .8);
  c = mix(c, c * vec3(1.045, 1.015, .95) + vec3(.018, .012, 0.), good);
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1. + good * .05);
  float rimmed = smoothstep(.35, .95, length((uv - .5) * vec2(1.1, 1.25)));
  c *= 1. - bad * rimmed * .45;
  if (uRain > .01) {
    float r = drops(uv, 46., 2.6, 1.) * .5 + drops(uv, 78., 2., 7.) * .3;
    c += vec3(.62, .74, .86) * r * uRain * .5;
  }
  if (uPaper > .5) {
    float f1 = 1. + sin(uClock * 7.3) * .05 + sin(uClock * 12.7 + 1.) * .035 + sin(uClock * 2.1) * .04, f2 = 1. + sin(uClock * 6.1 + 2.) * .05 + sin(uClock * 14.3) * .03;
    float a1 = exp(-dot((uv - vec2(-.05, .72)) * vec2(1.5, 1.7), (uv - vec2(-.05, .72)) * vec2(1.5, 1.7)) * 2.6) * f1, a2 = exp(-dot((uv - vec2(1.06, .42)) * vec2(1.6, 1.7), (uv - vec2(1.06, .42)) * vec2(1.6, 1.7)) * 2.8) * f2;
    c *= .84 + vec3(.62, .46, .26) * (a1 + a2);
    c += vec3(1., .5, .16) * (a1 + a2) * .022;
  }
  if (good > .05 && uPaper < .5) {
    // Sol üstten süzülen güneş huzmeleri
    vec2 d = uv - vec2(-.15, 1.2);
    float a = atan(d.y, d.x);
    float ray = (sin(a * 26. + uClock * .11) * .5 + .5) * (sin(a * 11. - uClock * .07) * .5 + .5);
    c += vec3(1., .82, .5) * ray * smoothstep(1.5, .2, length(d)) * good * .17;
  }
  c += vec3(.55, .66, .9) * uFlash * (.22 + l * .9) * (1. - smoothstep(.45, 1., l)); // bulut gibi zaten parlak yerler patlamaz
  outputColor = vec4(c, inputColor.a);
}`;

class Sky extends Effect {
  constructor() {
    super('Sky', FRAG, { uniforms: new Map<string, Uniform>([['uMood', new Uniform(0)], ['uPaper', new Uniform(0)], ['uRain', new Uniform(0)], ['uFlash', new Uniform(0)], ['uClock', new Uniform(0)], ['uSize', new Uniform(new Vector2(1, 1))]]) });
  }
}

export const Weather = memo(function Weather({ mood, theme }: { mood: number; theme: MapTheme }) {
  const effect = useMemo(() => new Sky(), []);
  const size = useThree((s) => s.size);
  const calm = useMemo(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const now = useRef<number | null>(null);
  const seen = useRef(tide.value);
  useEffect(() => () => effect.dispose(), [effect]);
  useFrame(() => {
    const dt = Math.min(0.1, Math.max(0, tide.value - seen.current));
    seen.current = tide.value;
    // Hava yavaş yavaş döner; harita ilk açıldığında olduğu gibidir
    now.current = now.current === null || calm ? mood : now.current + (mood - now.current) * (1 - Math.exp(-dt / 1.6));
    const m = now.current;
    const u = effect.uniforms;
    // Savaş odasında yağmur yağmaz, yalnızca mum söner; gece zaten karanlıktır, okunmaz hâle gelmesin
    u.get('uPaper')!.value = theme.paper ? 1 : 0;
    u.get('uMood')!.value = m < 0 && theme.torches ? m * 0.6 : m;
    u.get('uRain')!.value = calm || theme.table ? 0 : Math.min(1, Math.max(0, (RAIN_AT - m) / 0.3));
    u.get('uFlash')!.value = calm || theme.table || m > STORM_AT ? 0 : flash(tide.value);
    u.get('uClock')!.value = tide.value;
    u.get('uSize')!.value.set(size.width, size.height);
    weather.value = m;
  }, -2);
  return <primitive object={effect} />;
});

/** Işıkların ve bulutların okuduğu anlık hava. */
export const weather = { value: 0 };

/** Güneş, kapalı havada söner; gölgeler kaybolmaz ama yumuşar. */
export function Daylight({ theme, sun, sky }: { theme: MapTheme; sun: React.RefObject<DirectionalLight | null>; sky: React.RefObject<HemisphereLight | null> }) {
  useFrame(() => {
    if (!sun.current || !sky.current) return;
    const m = weather.value;
    sun.current.intensity = theme.sun.power * (1 + (m < 0 ? m * 0.42 : m * 0.05));
    sky.current.intensity = theme.sky[2] * (1 + (m < 0 ? m * 0.1 : m * 0.02));
  });
  return null;
}
