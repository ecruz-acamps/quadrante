// If-None-Match do navegador: pode trazer várias versões ("a", "b") ou W/"a"; "*" vale para qualquer uma
export function mesmaVersao(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(",").some((v) => {
    const t = v.trim();
    return t === "*" || t === etag || t === `W/${etag}`;
  });
}
