/**
 * Genel esyayi (eski kart) sandiktan alinmis gibi oyuncuya verir.
 *
 * Alim yolu gercek (`buyShopItem`): etkiler, `onPick` ve onay mesajlari
 * isliyor. Yalnizca bedel geri veriliyor ki etkiyi olcen test fiyata
 * bagli kalmasin; esyanin kendi verdigi ya da aldigi altin yerinde.
 */
export function buyGlobal(room, client, itemId) {
  const player = room.state.players.get(client.sessionId);
  const { gold, goldSpent } = player;
  const purse = 1e9;
  player.shopOffers = [{ id: itemId }];
  player.gold = purse;
  room.buyShopItem(client, { itemId });
  const paid = (player.goldSpent ?? 0) - (goldSpent ?? 0);
  player.gold = gold + (player.gold + paid - purse);
  player.goldSpent = goldSpent;
  return player.shopOffers.length === 0;
}

/**
 * Katalogda kule motoruna yigin ekleyen genel esya kalmadi (Isinma Turu
 * 2026-12-28'de kalkti) ama mekanizma duruyor. Bu yigini var olan bir genel
 * esyaya takar; her test dosyasi kendi surecinde kostugu icin baskasina sizmaz.
 * Kesintisiz ates edilen her saniye atis hizi +%5, en cok 10; hedefsiz sifir.
 */
export const RITIM_YIGINI = "card-test-ritim";
export function ritimEsyasi(cardCatalog, id = "regulator") {
  const card = cardCatalog.find((entry) => entry.id === id);
  card.grants = { stacks: [{ id: RITIM_YIGINI, trigger: "activeSecond", stat: "fireRate", perStack: 0.05, max: 10, resetOn: "noTarget" }] };
  return id;
}
