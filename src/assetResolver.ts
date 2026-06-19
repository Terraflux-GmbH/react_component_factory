const THEME_BASE = '/productops-themes';
const PUBLIC_BASE = '';

export function resolveAsset(filename: string): { src: string; fallback: string } {
  return {
    src: `${THEME_BASE}/${filename}`,
    fallback: `${PUBLIC_BASE}/${filename}`,
  };
}
