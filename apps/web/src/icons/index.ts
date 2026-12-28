import { glyphs } from "./glyphs";
import { itemIcons } from "./item-icons";
import type { IconDrawing } from "./draw";

/** Esyalar, kartlar ve arayuz simgeleri tek ad uzayinda; esya kimligi kendi simgesinin adi. */
const ALL_ICONS: Readonly<Record<string, IconDrawing>> = { ...glyphs, ...itemIcons };

/** Bilinmeyen adin simgesi: bos kare yerine isaretli kutu, oyuncu aciklamayi yine okuyor. */
const FALLBACK = "kayitsiz";

export function hasIcon(name: string) {
  return name in ALL_ICONS;
}

/** Sablon metinlerine (HUD) gomulen simge. */
export function iconMarkup(name: string): string {
  const icon = ALL_ICONS[name] ?? ALL_ICONS[FALLBACK];
  return `<svg class="ic ic--${icon.family}" viewBox="0 0 48 48" aria-hidden="true">${icon.body}</svg>`;
}

const templates = new Map<string, Element>();

/** Simgenin kendi SVG elemani; cizim bir kez ayristirilip kopyalaniyor. */
export function makeIcon(name: string): Element {
  let template = templates.get(name);
  if (!template) {
    const holder = document.createElement("span");
    holder.innerHTML = iconMarkup(name);
    template = holder.firstElementChild!;
    templates.set(name, template);
  }
  return template.cloneNode(true) as Element;
}
