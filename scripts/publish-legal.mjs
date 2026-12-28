/**
 * Uygulamadaki aydınlatma metninden internet sayfasını üretir: docs/gizlilik/index.html
 *   node scripts/publish-legal.mjs
 * Google Play bu sayfanın adresini ister. Ad ve e-posta .env dosyasından okunur.
 */
import fs from 'node:fs';
import { adConsentText, notice, NOTICE_DATE } from '../src/legal/texts.ts';

process.chdir(new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const c = { name: process.env.VITE_CONTROLLER_NAME, email: process.env.VITE_CONTROLLER_EMAIL };
if (!c.name || !c.email) { console.error('Eksik: .env içine VITE_CONTROLLER_NAME ve VITE_CONTROLLER_EMAIL yaz.'); process.exit(1); }

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const T = {
  tr: { title: 'Bilge Sancak: Gizlilik Politikası ve Aydınlatma Metni', date: 'Son güncelleme', ads: 'Kişiselleştirilmiş reklam için açık rıza metni', adsNote: 'Bu rıza uygulamada ayrı bir ekranda sorulur, isteğe bağlıdır ve Gizlilik menüsünden her an geri alınabilir.',
    del: 'Verilerini silme', delP: ['Uygulamada: ana menü > Gizlilik > Verilerimi sil. Sunucudaki oyuncu kaydın ve telefondaki veriler hemen silinir.', `Uygulamayı kaldırdıysan yeniden kurup giriş yaparak silebilir ya da oyunda kullandığın Google adresinden ${c.email} adresine "hesabımı sil" yazabilirsin. En geç 30 gün içinde silinir.`] },
  en: { title: 'Bilge Sancak: Privacy Policy', date: 'Last updated', ads: 'Explicit consent text for personalised ads', adsNote: 'This consent is requested on a separate screen, is optional and can be withdrawn anytime in the Privacy menu.',
    del: 'Deleting your data', delP: ['In the app: main menu > Privacy > Delete my data. Your player record on the server and the data on your phone are deleted immediately.', `If you have uninstalled the app, you can reinstall it, sign in and delete your data, or write "delete my account" to ${c.email} from the Google address you used in the game. It is deleted within 30 days.`] },
};
const sec = (h, ps, id = '') => `<h2${id && ` id="${id}"`}>${esc(h)}</h2>\n${ps.map((p) => `<p>${esc(p)}</p>`).join('\n')}`;
const part = (l) => `<article lang="${l}" id="${l}">\n<h1>${esc(T[l].title)}</h1>\n<p class="d">${T[l].date}: ${NOTICE_DATE}</p>\n${notice(l, c).map((s) => sec(s.h, s.p)).join('\n')}
${sec(T[l].ads, [adConsentText[l], T[l].adsNote])}\n${sec(T[l].del, T[l].delP, l === 'tr' ? 'veri-silme' : 'delete-data')}
<p><a href="https://policies.google.com/privacy">Google</a> · <a href="https://supabase.com/privacy">Supabase</a> · <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">GitHub</a></p>\n</article>`;
fs.mkdirSync('docs/gizlilik', { recursive: true });
fs.writeFileSync('docs/gizlilik/index.html', `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(T.tr.title)}</title>
<style>body{margin:0;background:#f6ecd2;color:#2b1a0d;font:17px/1.6 system-ui,sans-serif}main{max-width:680px;margin:auto;padding:24px 20px 60px}h1{font-size:1.7rem;line-height:1.25}h2{font-size:1.15rem;margin:1.8em 0 .3em}p{margin:.5em 0}a{color:#8a1c1c}.d{opacity:.7}article+article{border-top:2px solid #2b1a0d33;margin-top:48px;padding-top:16px}</style></head>
<body><main><nav><a href="#tr">Türkçe</a> · <a href="#en">English</a></nav>\n${part('tr')}\n${part('en')}\n</main></body></html>\n`);
console.log('Yazıldı: docs/gizlilik/index.html');
