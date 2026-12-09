// "Get the Android app" banner for the browser build. The browser game needs a keyboard and mouse; the Android app has
// touch controls. So the banner is shown only on an Android phone or tablet, only in the browser (never inside the app
// itself or the desktop build), only on the title and menu screens, and only once a release actually carries an .apk:
// it asks GitHub for the project's releases and links the newest .apk it finds, so nobody is sent to a dead link.
import { G } from './core.js';

const REPO = 'skellatora-jpg/last-line-of-earth', KEY = 'lloe_apk', OFF = 'lloe_apk_off';
const force = /[?&]apkbanner=1/.test(location.search); // for testing on a PC: show it regardless of device

function onAndroidBrowser() {
  const ua = navigator.userAgent || '';
  if (!/Android/i.test(ua)) return false;                                   // PCs, Macs, iPhones (an .apk is no use there)
  if (/; wv\)/.test(ua) || window.Capacitor || window.cordova) return false; // already inside the app's web view
  if (!/^https?:$/.test(location.protocol)) return false;                    // packaged build
  return true;
}
async function newestApk() {
  try { const c = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (c) return c.url ? c : null; } catch (e) {}
  let found = { url: '' };
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, { headers: { Accept: 'application/vnd.github+json' } });
    if (r.ok) for (const rel of await r.json()) { const a = (rel.assets || []).find(a => /\.apk$/i.test(a.name)); if (a) { found = { url: a.browser_download_url, mb: Math.round(a.size / 1048576) }; break; } }
    else return null; // rate-limited or offline: say nothing, try again next visit
  } catch (e) { return null; }
  try { sessionStorage.setItem(KEY, JSON.stringify(found)); } catch (e) {}
  return found.url ? found : null;
}
export async function initApkBanner() {
  if (!force && !onAndroidBrowser()) return;
  try { if (!force && sessionStorage.getItem(OFF)) return; } catch (e) {}
  let apk = await newestApk();
  if (!apk) { if (!force) return; apk = { url: `https://github.com/${REPO}/releases`, mb: 0 }; }
  const st = document.createElement('style');
  st.textContent = `#apkbar{position:fixed;left:0;right:0;top:0;z-index:9999;display:flex;align-items:center;gap:10px;padding:10px 12px;padding-top:calc(10px + env(safe-area-inset-top));
    background:linear-gradient(#20283c,#141a2a);border-bottom:2px solid #ffb020;color:#fff;font:600 14px/1.25 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.5)}
    #apkbar .t{flex:1;min-width:0}#apkbar .t small{display:block;font-weight:400;color:#b8c4dc;font-size:12px}
    #apkbar a{flex:none;background:#ffb020;color:#1a1200;text-decoration:none;padding:10px 14px;border-radius:6px;font-weight:800;white-space:nowrap}
    #apkbar button{flex:none;background:none;border:0;color:#b8c4dc;font-size:24px;line-height:1;padding:6px 8px}`;
  document.head.appendChild(st);
  const bar = document.createElement('div'); bar.id = 'apkbar';
  bar.innerHTML = `<div class="t">Playing on a phone?<small>The Android app has touch controls${apk.mb ? ` · ${apk.mb} MB` : ''}</small></div><a href="${apk.url}" rel="noopener">GET THE APP</a><button aria-label="Close">×</button>`;
  bar.querySelector('button').onclick = () => { bar.remove(); clearInterval(iv); try { sessionStorage.setItem(OFF, '1'); } catch (e) {} };
  document.body.appendChild(bar);
  // keep it off the screen while a mission is running
  const iv = setInterval(() => { const hide = G.state === 'play' || G.state === 'cutscene' || G.state === 'paused' || G.state === 'dead'; bar.style.display = hide ? 'none' : 'flex'; }, 300);
}
