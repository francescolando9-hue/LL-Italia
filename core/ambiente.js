// I dati tecnici del dispositivo per il registro dei dispositivi (dalla 0.66.2,
// decisione di Francesco del 13/12/2026): sistema e versione, browser, e se
// l'app è aperta dalla Home (display-mode standalone). Si mandano alla
// registrazione (`chiedi`, `accetta`) e alla ripresa del collegamento
// (`rinnova`); le funzioni li salvano nella riga del dispositivo e il
// gestionale li mostra in una riga corta («Android 14 · Chrome 131 · dalla
// Home»).
//
// Solo dati tecnici del browser: niente modello del telefono, niente
// identificativi. Sistema e browser con la versione principale, nella forma
// che le funzioni accettano (lettere, cifre, spazio, punto; al più 30
// caratteri: funzioni/src/accesso.js, AMBIENTE_TESTO).
//
// Android e Windows: lo user agent ridotto di Chrome dice sempre «Android 10»
// e «Windows NT 10.0»; la versione vera la danno gli User-Agent Client Hints
// (`platformVersion`), quando il browser li ha. Senza, Android resta quello
// dello user agent e Windows resta «Windows».

const LIMITE_MS = 1000;

export function sistemaDa(ua = '', piattaforma = '', versione = '') {
  const maggiore = Number.parseInt(String(versione || '').split('.')[0], 10);
  if (/\b(iPhone|iPad|iPod)\b/.test(ua)) {
    const m = ua.match(/OS (\d+)[_.](\d+)/);
    return m ? `iOS ${m[1]}.${m[2]}` : 'iOS';
  }
  if (piattaforma === 'Android' || /Android/.test(ua)) {
    if (piattaforma === 'Android' && maggiore > 0) return `Android ${maggiore}`;
    const m = ua.match(/Android (\d+)/);
    return m ? `Android ${m[1]}` : 'Android';
  }
  if (piattaforma === 'Windows' || /Windows/.test(ua)) {
    if (piattaforma === 'Windows' && maggiore >= 13) return 'Windows 11';
    if (piattaforma === 'Windows' && maggiore > 0) return 'Windows 10';
    return 'Windows';
  }
  if (/CrOS/.test(ua) || piattaforma === 'Chrome OS') return 'ChromeOS';
  if (piattaforma === 'macOS' || /Macintosh|Mac OS X/.test(ua)) return piattaforma === 'macOS' && maggiore > 0 ? `macOS ${maggiore}` : 'macOS';
  if (piattaforma === 'Linux' || /Linux/.test(ua)) return 'Linux';
  return '';
}

// Il browser con la versione principale. L'ordine conta: Edge, Opera e
// Samsung Internet dicono anche «Chrome», Chrome dice anche «Safari».
const BROWSER = [
  [/EdgA?\/(\d+)/, 'Edge'],
  [/EdgiOS\/(\d+)/, 'Edge'],
  [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
  [/OPR\/(\d+)/, 'Opera'],
  [/FxiOS\/(\d+)/, 'Firefox'],
  [/Firefox\/(\d+)/, 'Firefox'],
  [/CriOS\/(\d+)/, 'Chrome'],
  [/Chrome\/(\d+)/, 'Chrome'],
  [/Version\/(\d+)(?:\.\d+)*.*Safari/, 'Safari'],
];
export function browserDa(ua = '') {
  for (const [forma, nome] of BROWSER) {
    const m = ua.match(forma);
    if (m) return `${nome} ${m[1]}`;
  }
  return '';
}

export function dallaHome() {
  try {
    if (navigator.standalone === true) return true;
    return typeof matchMedia === 'function' && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches);
  } catch {
    return false;
  }
}

// { sistema?, browser?, dallaHome }: mai un errore, al più un secondo d'attesa.
export async function ambienteDispositivo() {
  const ua = String(navigator.userAgent || '');
  const uad = navigator.userAgentData;
  let versione = '';
  if (uad && typeof uad.getHighEntropyValues === 'function') {
    try {
      const alta = await Promise.race([uad.getHighEntropyValues(['platformVersion']), new Promise(ok => setTimeout(() => ok(null), LIMITE_MS))]);
      versione = alta && typeof alta.platformVersion === 'string' ? alta.platformVersion : '';
    } catch { /* senza: resta lo user agent */ }
  }
  const sistema = sistemaDa(ua, uad && typeof uad.platform === 'string' ? uad.platform : '', versione);
  const browser = browserDa(ua);
  return { ...(sistema ? { sistema } : {}), ...(browser ? { browser } : {}), dallaHome: dallaHome() };
}

// Le parti della riga corta del gestionale: ['Android 14', 'Chrome 131', 'app installata'],
// o []. «app installata» e non «dalla Home», che si confonde con la Home dell'app
// (Designer, 13/12/2026).
export function partiAmbiente(d) {
  if (!d) return [];
  const casa = d.dallaHome === true ? 'app installata' : d.dallaHome === false ? 'dal browser' : '';
  return [d.sistema, d.browser, casa].filter(Boolean);
}

// La riga corta come testo: «Android 14 · Chrome 131 · app installata», o ''.
export function rigaAmbiente(d) {
  return partiAmbiente(d).join(' · ');
}
