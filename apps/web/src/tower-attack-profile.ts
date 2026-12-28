import { TRANSFERS, TRANSFER_IDS, getTowerAttackProfile, getTowerAttackProfiles, type TowerAttackProfile, type TowerDefinition, type TowerStatsWire } from "@karayel/shared";
import { damageTypeCodex } from "./codex";
import { t, type MessageKey } from "./i18n";

type Row = { key: keyof TowerAttackProfile; label: string; value: string; hint?: string };

const modeHints: Partial<Record<string, MessageKey>> = {
  "warrior-3": "profile.isolated", "warrior-5": "profile.overdrive", "warrior-6": "profile.chain",
  "zeynep-3": "profile.modes", "archer-2": "profile.burst", "archer-3": "profile.detonation",
  "archer-4": "profile.execute", "archer-5": "profile.release"
};

function rows(profiles: TowerAttackProfile[], modeHint?: string): Row[] {
  const names = (format: (p: TowerAttackProfile) => string) => [...new Set(profiles.map(format))].join(" / ");
  const transfer = names(p => t(`profile.transfer.${p.transfer}`));
  const hasRole = profiles.some(p => p.transfer !== "none");
  return [
    { key: "delivery", label: t("profile.delivery"), hint: modeHint,
      value: names(p => p.delivery === "none" ? t("profile.none") : t(`profile.delivery.${p.delivery}`)) },
    { key: "damageType", label: t("sheet.damageType"), value: names(p => damageTypeCodex[p.damageType].name),
      hint: profiles.length === 1 && profiles[0].damageType !== "none" ? damageTypeCodex[profiles[0].damageType].text : undefined },
    { key: "scope", label: t("profile.scope"),
      value: names(p => p.scope === "none" ? t("profile.none") : t(`profile.scope.${p.scope}`)) },
    { key: "transfer", label: t("profile.transfer"), value: transfer,
      hint: hasRole ? t("profile.transferRule") : undefined }
  ];
}

export function transferGuide(tower: TowerDefinition) {
  const profiles = getTowerAttackProfiles(tower);
  return TRANSFER_IDS.flatMap(kind => {
    const pair = TRANSFERS[kind];
    const gives = profiles.some(p => p.transfer === "giver" && (pair.field === "rail" ? tower.id === "zeynep-8" : p.damageType === pair.field));
    const receives = profiles.some(p => p.transfer === "receiver" && p.damageType === pair.shot);
    if (!gives && !receives) return [];
    return [{ label: t(`transfer.${pair.field}`) + " + " + damageTypeCodex[pair.shot].name,
      value: t(`transfer.${kind}`), hint: t(`transfer.${kind}.effect`) }];
  });
}

export function archiveAttackRows(tower: TowerDefinition) {
  const hint = modeHints[tower.id];
  return rows(getTowerAttackProfiles(tower), hint && t(hint));
}

export function describeLiveAttack(tower: TowerDefinition, stats?: TowerStatsWire) {
  const profile = getTowerAttackProfile(tower, stats?.attackMode);
  const pierced = profile.delivery === "projectile" && profile.scope === "single" && (stats?.pl ?? 0) > 1;
  const result = rows([pierced ? { ...profile, scope: "piercing" } : profile]);
  if (tower.id === "zeynep-3" && profile.delivery === "none") {
    result[0].value = stats ? t("profile.inactive") : "—";
  }
  const summary = profile.delivery === "none" && tower.id !== "zeynep-3" ? ""
    : result.filter(row => row.key === "delivery" || (row.key === "damageType" && profile.damageType !== "none"))
      .map(row => row.value).join(" · ");
  return { rows: result, summary, damageType: profile.damageType };
}
