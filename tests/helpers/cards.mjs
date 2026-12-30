import { getCardDefinition } from "../../packages/shared/dist/index.js";

/** Karti oyuncuya kurulumda secmis gibi verir (`takeCard`); reddedilirse `false`. */
export function takeCard(room, client, cardId) {
  return room.takeCard(client, room.state.players.get(client.sessionId), getCardDefinition(cardId));
}

/**
 * Katalogda kule motoruna yigin ekleyen kart kalmadi (Isinma Turu
 * 2026-12-28'de kalkti) ama mekanizma duruyor. Bu yigini var olan bir
 * karta takar; her test dosyasi kendi surecinde kostugu icin baskasina sizmaz.
 * Kesintisiz ates edilen her saniye atis hizi +%5, en cok 10; hedefsiz sifir.
 */
export const RITIM_YIGINI = "card-test-ritim";
export function ritimEsyasi(cardCatalog, id = "regulator") {
  const card = cardCatalog.find((entry) => entry.id === id);
  card.grants = { stacks: [{ id: RITIM_YIGINI, trigger: "activeSecond", stat: "fireRate", perStack: 0.05, max: 10, resetOn: "noTarget" }] };
  return id;
}
