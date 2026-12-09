/**
 * Yerel kipte `node:net` yerine. Odanin hiz sinirlayicisi, sunucuya istek
 * geldiginde IP surumunu soruyor; yerelde istek olmadigi icin cagrilmiyor,
 * ama modul yuklenebilmeli.
 */
export function isIP(value: string) {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) return 4;
  return value.includes(":") ? 6 : 0;
}
