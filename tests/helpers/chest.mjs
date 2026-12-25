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
