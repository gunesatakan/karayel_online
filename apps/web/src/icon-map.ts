import type { AmmoType, HirableWorkerRole, ResourceKind } from "@karayel/shared";

/**
 * Oyundaki kimliklerin simge adlari (`icons/`). Kendi simgesi olan her sey
 * (esya, isci dali, durum, dalga tipi) dogrudan kimligiyle bulunuyor; burada
 * yalnizca adi baska olanlar var.
 */
export const LAUNCH_ICONS = {
  towers: "kulem", skills: "beceri", worker: "isciIs", chest: "sandik", cards: "esyalar", creative: "yaratici"
} as const;

export const BUILD_GROUP_ICONS = { towers: "kulem", wall: "duvar", supply: "uretim" } as const;

export const SKILL_ICONS: Readonly<Record<string, readonly string[]>> = {
  warrior: ["yonlendir", "kalkan", "infaz"],
  zeynep: ["hizlan", "alanTut", "yavaslat"]
};

export const ULTIMATE_ICONS: Readonly<Record<string, string>> = { warrior: "otomasyon", zeynep: "ferman" };

/** Ucube'nin seviye secimleri; zincir oyunun ortak zincir simgesi, otekiler kendi adiyla. */
export function getUcubePerkIcon(perkId: string): string {
  return perkId === "chain" ? "zincir" : perkId;
}

export const AMMO_ICONS: Readonly<Record<AmmoType | "energy", string>> = {
  bullet: "kursun", auraCrystal: "aura", powerCrystal: "guc", energy: "enerji"
};

export const DAMAGE_ICONS: Readonly<Record<string, string>> = {
  physical: "physical", electric: "electric", psychic: "psychic", fire: "fire", light: "light", cellular: "cellular", true: "true", none: "none"
};

export const TARGETING_ICONS: Readonly<Record<string, string>> = {
  first: "first", last: "last", strongest: "strongest", weakest: "weakest", closest: "closest", marked: "marked", random: "random"
};

export const WORKER_ROLE_ICONS: Readonly<Record<HirableWorkerRole, string>> = {
  crystalCollector: "topla", energyTransport: "tasi", ammoCollector: "topla", ammoTransport: "tasi", repairer: "onar"
};

const WORKER_BRANCH_ICONS: Readonly<Record<string, string>> = {
  gather: "kazma", gatherLoad: "sepet", transport: "buyuk", transportSpeed: "hizli"
};

export type WorkerSkillIcon = { icon: string; resource?: ResourceKind; badge?: string; corner?: string };

/** "gather-energy-2": hammadde resmi, kosede dalin isi, ust solda kademesi. */
export function getWorkerSkillIcon(skillId: string): WorkerSkillIcon {
  const [branch, kind, rank] = skillId.split("-");
  const badge = WORKER_BRANCH_ICONS[branch];
  if (!badge) return { icon: skillId };
  const corner = rank === "2" ? "II" : undefined;
  return kind === "all" ? { icon: "tumu", badge, corner } : { icon: "tumu", resource: kind as ResourceKind, badge, corner };
}

/** Kule panelindeki sayilarin simgesi; anahtarlar `tower-sheet.ts`teki satirlar. */
const STAT_ICONS: Readonly<Record<string, string>> = {
  dps: "dps", d: "hasar", f: "hiz", r: "menzil", cc: "kritik", cm: "kritikHasar", xb: "patlama", dx: "kosul",
  hitType: "vurusTuru", aoe: "etkiAlani", pierce: "delme", cone: "koni", blades: "bicak", tr: "donus", ac: "nisanKonisi", ps: "mermiHizi",
  fx: "etki", hp: "govde", heat: "isi", ammo: "kursun", raw: "hammadde", energy: "enerji", ammoType: "kursun", perf: "performans",
  hs: "atisIsisi", hc: "soguma", brake: "fren", su: "surekli", ec: "atisEnerji", oe: "calisma", am: "atisMuhimmat", full: "doluDepo",
  next: "sonraki", refund: "iade", total: "toplamHasar", "live-dps": "istatistik", kills: "oldurme", parts: "parca",
  relay: "aktarim", links: "baglanti", "relay:power": "aktarim", "relay:energy": "atisEnerji", "relay:links": "baglanti",
  delivery: "saldiriKipi", scope: "hedefTuru", transfer: "girdi",
  "fx:coolant": "soguma", "fx:arc:cover": "kulem", "fx:arc:cooling": "soguma", "fx:arc:range": "menzil", "fx:arc:burn": "burn",
  "fx:arc:pierce": "delme", "fx:arc:chain": "zincir", "fx:arc:bounce": "zincir",
  "fx:lg:chain": "zincir", "fx:lg:blast": "patlama", "fx:lg:execute": "infaz", "fx:lg:shatter": "parcalan", "fx:lg:chrono": "zamanYarasi",
  "fx:lg:link": "baglanti", "fx:lg:gravity": "graviton-cekirdegi", "fx:lg:freeze": "freeze"
};

export function getStatIcon(key: string): string {
  return STAT_ICONS[key] ?? (key.startsWith("fx:") ? key.slice(3) : "etki");
}
