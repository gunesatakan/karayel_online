import { makeIcon } from "./icons";
import { makeGrid, makeTileButton, onTilePress } from "./panel-kit";

/**
 * Oyunu bekleten secim penceresi: dalga sonunun bedava karti ve Ucube'nin
 * seviye secimi. Her secenegin ne yaptigi kendi satirinda yaziyor, tek
 * dokunus alir; alinan geri verilmiyor. Perde acilir acilmaz gelen dokunusu
 * cagiran taraf eliyor (`CARD_DRAFT_GUARD_MS`).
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

  const head = document.createElement("div");
  head.className = "pk-head__row";
  const line = document.createElement("p");
  line.className = "pk-info";
  line.append(text("strong", "", view.title), text("span", "pk-info__note", view.step));
  head.append(line);
  const status = document.createElement("span");
  status.className = "card-draft__status";
  status.setAttribute("role", "status");
  const tiles = view.options.map((option) => {
    const tile = makeTileButton({
      key: option.id, title: option.name, note: option.description, icon: makeIcon(option.icon),
      corner: option.fresh ? view.freshLabel : undefined, className: `card-draft__option${option.className ? ` ${option.className}` : ""}`
    });
    tile.dataset.cardId = option.id;
    const name = text("span", "card-draft__name", option.name);
    if (option.tag) name.append(text("small", "", option.tag));
    tile.append(name, text("span", "card-draft__text", option.description));
    onTilePress(tile, () => view.onPick(option.id));
    return tile;
  });
  panel.append(head, text("p", "pk-detail", view.hint), makeGrid(tiles, "card-draft__grid"));
  if (view.reroll) {
    const { label, text: about, enabled, use } = view.reroll;
    const tile = makeTileButton({ key: "reroll", title: label, note: about, icon: makeIcon("yenile"), enabled, className: "card-draft__reroll" });
    tile.append(text("span", "card-draft__name", label), text("span", "card-draft__text", about));
    if (enabled) onTilePress(tile, use);
    panel.append(makeGrid([tile], "card-draft__actions"));
  }
  panel.append(status);
  root.replaceChildren(veil, panel);
}

function text(tag: string, className: string, value: string) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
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
