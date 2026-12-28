import Phaser from "phaser";

/**
 * Kucultulen gorseller keskin.
 *
 * Kule ve dusman gorselleri 512 piksel, ekranda ~70. Ekran karti bu kucultmede
 * hazir ara boylardan en yakin ikisini karistiriyor ve sonuc yumusuyor
 * (olculen keskinlik: tam keskinin ~%67'si). Bir kademe daha ayrintili boyu
 * secince ~%97; hareket ederken titreme artmiyor. Ara boyu olmayan dokularda
 * (ikinin kuvveti olmayan, buyutulen) hicbir etkisi yok.
 */
export const TEXTURE_SHARPNESS_BIAS = -1;

/** Sprite cizen golgelendiriciler: masaustu MULTI; telefon hatti (MobilePipeline) SINGLE metnini kullaniyor. */
const SPRITE_SHADERS = /PHASER_(MULTI|SINGLE)_FS/;

export function sharpenSpriteShader(source: string) {
  if (!source || !SPRITE_SHADERS.test(source)) return source;
  return source.replace(
    /texture2D\((uMainSampler(?:\[\d+\])?), outTexCoord\)/g,
    `texture2D($1, outTexCoord, ${TEXTURE_SHARPNESS_BIAS.toFixed(1)})`
  );
}

type ShaderUtils = { parseFragmentShaderMaxTextures(source: string, maxTextures: number): string };

/** `new Phaser.Game`'den once bir kez: Phaser butun golgelendiricileri bu islevden geciriyor. */
export function installSharpTextures() {
  const utils = Phaser.Renderer.WebGL.Utils as unknown as ShaderUtils;
  const parse = utils.parseFragmentShaderMaxTextures;
  utils.parseFragmentShaderMaxTextures = (source, maxTextures) => sharpenSpriteShader(parse(source, maxTextures));
}
