// Versión publicada en GitHub Releases. Lógica pura (la prueba tests/version.test.js).
const REPO = 'EmilianoLedesma/control-honorarios';
export const URL_RELEASE = `https://api.github.com/repos/${REPO}/releases/latest`;

/** true si `a` es una versión más nueva que `b` ("1.10.0" > "1.9.2"). Con un formato raro, false: mejor no molestar. */
export function masNueva(a: string, b: string): boolean {
  const p = (v: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number);
  const x = p(a), y = p(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

type Release = { tag_name?: string; assets?: { name?: string; browser_download_url?: string }[] };
/** El APK del release si es más nuevo que la versión instalada. Solo acepta descargas de este repositorio. */
export function apkNuevo(r: Release | null | undefined, instalada: string): { version: string; url: string } | null {
  const version = (r?.tag_name ?? '').replace(/^v/, '');
  if (!masNueva(version, instalada)) return null;
  const url = r?.assets?.find((a) => /\.apk$/i.test(a.name ?? ''))?.browser_download_url ?? '';
  return url.startsWith(`https://github.com/${REPO}/releases/download/`) ? { version, url } : null;
}
