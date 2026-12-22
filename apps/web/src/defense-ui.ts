import { activityLabels, type DefenseSummary, type TowerActivity } from "@karayel/shared";
import { t } from "./i18n";
import { localizeTowerName } from "./server-text";

/**
 * Native modal traps keyboard focus and prevents accidental clicks on the map.
 *
 * `changed` verilirse ilk `changed.length` satir tek tek yazilir: degisen
 * satir one cikar, degismeyen geri cekilir. Onizlemede sekiz satirin cogu
 * ayni kaliyordu ve tek kazanc aralarinda kayboluyordu.
 */
export function openDefenseDialog(title: string, lines: string[], confirm?: () => void, changed?: readonly boolean[], confirmLabel = t("report.dialog.apply")) {
  document.querySelector("#defense-dialog")?.remove();
  const dialog = document.createElement("dialog");
  dialog.id = "defense-dialog";
  dialog.className = "defense-dialog";
  const heading = document.createElement("h2");
  heading.id = "defense-dialog-heading";
  dialog.setAttribute("aria-labelledby", heading.id);
  heading.textContent = title;
  const content = document.createElement("div");
  content.style.whiteSpace = "pre-wrap";
  if (changed?.length) {
    for (const [index, line] of lines.entries()) {
      const row = document.createElement("div");
      // Bos satir ayirac; bos bir div yuksekliksiz kalip ayiraci yutardi.
      row.textContent = line || "\u00a0";
      if (index < changed.length) row.className = `defense-dialog__line defense-dialog__line--${changed[index] ? "changed" : "same"}`;
      content.append(row);
    }
  } else {
    content.textContent = lines.join("\n");
  }
  const actions = document.createElement("div");
  // Satir kaydirilmali: tasan sag yasli satir sola, kaydirilamayan alana
  // itiliyordu ve telefonda Kapat ile ilk secenekler hic gorunmuyordu.
  actions.className = "defense-dialog__actions";
  const button = (label: string, action: () => void) => {
    const element = document.createElement("button");
    element.textContent = label;
    element.className = "defense-dialog__action";
    element.onclick = action;
    actions.append(element);
  };
  button(t("report.dialog.close"), () => dialog.close());
  if (confirm) button(confirmLabel, () => { dialog.close(); confirm(); });
  dialog.append(heading, content, actions);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/**
 * Geri alinamayan bir eylemin onayi (ornegin mactan cikis), ayni pencere
 * dilinde. Odak ilk dugmede, yani Vazgec'te: yanlislikla Enter cikarmasin.
 * Onay dugmesi koyu kirmizi cerceveli; kapatma yolu (Esc, Vazgec) hicbir
 * sey yapmiyor.
 */
export function openConfirmDialog(
  title: string,
  lines: string[],
  labels: { confirm: string; cancel: string },
  onConfirm: () => void
) {
  const dialog = openDefenseDialog(title, lines, onConfirm);
  dialog.classList.add("confirm-dialog");
  const [cancel, confirm] = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button"));
  cancel.textContent = labels.cancel;
  cancel.dataset.confirmCancel = "";
  confirm.textContent = labels.confirm;
  confirm.dataset.confirmAccept = "";
  confirm.style.background = "#4a1c22";
  confirm.style.borderColor = "#b4505a";
  cancel.focus({ preventScroll: true });
  return dialog;
}

/**
 * Kalici bir secim icin secenekleri alt alta, aciklamalariyla listeler.
 *
 * Secenekler eylem satirina dugme olarak eklendiginde telefonda satir
 * tasiyordu ve aciklama yalnizca `title` icindeydi -- dokunmatikte hic
 * okunamiyordu. Burada her secenek tam genislikte ve aciklamasi gorunur.
 * `onDismiss` secim yapilmadan kapanista cagrilir.
 */
export function openChoiceDialog<T extends string>(
  title: string,
  lines: string[],
  options: readonly { id: T; name: string; description: string }[],
  onChoose: (id: T) => void,
  onDismiss?: () => void
) {
  const dialog = openDefenseDialog(title, lines);
  let chosen = false;
  const list = document.createElement("div");
  list.className = "defense-dialog__choices";
  for (const option of options) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "defense-dialog__choice";
    const name = document.createElement("strong");
    name.textContent = option.name;
    const description = document.createElement("small");
    description.textContent = option.description;
    button.append(name, description);
    button.onclick = () => {
      chosen = true;
      dialog.close();
      onChoose(option.id);
    };
    list.append(button);
  }
  dialog.lastElementChild?.before(list);
  // showModal odagi o an tek dugme olan Kapat'a verdi; secenekler ondan once
  // eklendigi icin okuyucu ve klavye sirasi sondan basliyordu.
  list.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  if (onDismiss) dialog.addEventListener("close", () => { if (!chosen) onDismiss(); });
  return dialog;
}

export function defenseSummaryLines(summary: DefenseSummary) {
  return [
    t("report.defense.intro"),
    ...summary.rows.map((row) => `\n${t("report.defense.row", { name: localizeTowerName(row.definitionId, row.name), damage: row.damage, repaired: row.repaired })}${row.auraEnemySeconds ? ` · ${t("report.defense.aura", { v: row.auraEnemySeconds })}` : ""}${row.markAssistDamage ? ` · ${t("report.defense.markAssist", { v: row.markAssistDamage })}` : ""}\n`
      + Object.entries(row.seconds).filter(([, value]) => value >= 0.1)
        .map(([key, value]) => t("report.defense.seconds", { label: activityLabels[key as TowerActivity], v: value.toFixed(1) })).join(" · "))
  ];
}
