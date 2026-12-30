import { makeIcon } from "./icons";
import { createPanelInfo, makeGrid } from "./panel-kit";

/**
 * Oyunu bekleten secim penceresi: dalga sonunun bedava karti ve Ucube'nin
 * seviye secimi. Kucuk panellerle ayni kural: ilk dokunus ne oldugunu yazar,
 * ikinci dokunus (ya da "Seç") alir; alinan geri verilmiyor.
 */
export type CardPickOption = {
  id: string;
  name: string;
  /** Nadirlik gibi kisa etiket. */
  tag?: string;
  description: string;
  icon: string;
  className?: string;
  fresh?: boolean;
};

export type CardPickView = {
  label: string;
  title: string;
  /** Baslik yanindaki sayac: "BEDAVA KART 1/3". */
  step: string;
  hint: string;
  pickLabel: string;
  freshLabel?: string;
  options: readonly CardPickOption[];
  onPick: (id: string) => void;
  /** Elin bedava yenilemesi; hak harcandiysa karo kapali ama gorunur. */
  reroll?: { label: string; text: string; enabled: boolean; use: () => void };
};

export function renderCardPick(root: HTMLElement, view: CardPickView) {
  root.className = "card-draft card-draft--visible";
  const veil = document.createElement("div");
  veil.className = "card-draft__veil";
  const panel = document.createElement("section");
  panel.className = "card-draft__panel pk-root";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", view.label);

  const info = createPanelInfo({ onFocus: () => undefined, introTitle: view.title, intro: view.step, introDetail: view.hint });
  const row = document.createElement("div");
  row.className = "pk-head__row";
  row.append(info.line, info.go);
  const status = document.createElement("span");
  status.className = "card-draft__status";
  status.setAttribute("role", "status");
  const tiles = view.options.map((option) => {
    const tile = info.tile({
      key: option.id,
      title: option.name,
      note: option.tag,
      text: option.description,
      icon: makeIcon(option.icon),
      corner: option.fresh ? view.freshLabel : undefined,
      below: option.name,
      className: option.className,
      // Sunucu reddederse ayni karo yeniden denenebilsin.
      repeat: true,
      use: () => view.onPick(option.id),
      useLabel: view.pickLabel
    });
    tile.dataset.cardId = option.id;
    return tile;
  });
  panel.append(row, info.detail, makeGrid(tiles, "card-draft__grid"));
  if (view.reroll) {
    panel.append(makeGrid([info.tile({
      key: "reroll", title: view.reroll.label, text: view.reroll.text, icon: makeIcon("yenile"), below: view.reroll.label,
      enabled: view.reroll.enabled, repeat: true, use: view.reroll.use, useLabel: view.reroll.label
    })], "card-draft__actions"));
  }
  panel.append(status);
  root.replaceChildren(veil, panel);
}

/** Yanit beklerken secenekler kapali; `pickedId` alinan karoyu isaretliyor. */
export function setCardPickPending(root: HTMLElement | null | undefined, pending: boolean, status = "", pickedId?: string) {
  root?.querySelectorAll<HTMLButtonElement>(".card-draft__panel button").forEach((button) => {
    button.disabled = pending;
    button.classList.toggle("is-on", pending && button.dataset.cardId === pickedId);
  });
  const line = root?.querySelector<HTMLElement>(".card-draft__status");
  if (!line) return;
  line.textContent = status;
  line.classList.toggle("card-draft__status--error", !pending && Boolean(status));
}
