/**
 * Yerel kipte `node:crypto` yerine gecen taklit.
 *
 * Oda bunu yalnizca tek kisilik odanin sahip sirrini karsilastirmak icin
 * kullaniyor (`hashOwnerSecret` ve `timingSafeEqual`). Yerelde oda ve oyuncu
 * ayni cihazda; sirri gizlemenin bir anlami yok, gereken yalnizca ayni
 * girdinin ayni ciktiyi vermesi. "Ozet" bu yuzden metnin kendi baytlari.
 */
export function createHash(_algorithm: string) {
  let text = "";
  const hash = {
    update(value: string | Uint8Array) {
      text += typeof value === "string" ? value : new TextDecoder().decode(value);
      return hash;
    },
    digest() {
      return new TextEncoder().encode(text);
    }
  };
  return hash;
}

/** Node'unkinin aksine farkli uzunlukta hata firlatmiyor; esit degil diyor. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}
