import { Client, Room } from "colyseus.js";
import { getLocalClient } from "./local-mode";
import { SERVER_FULL_MESSAGE, WIRE_DELTA_PROTOCOL } from "@karayel/shared";

let sharedClient: Client | undefined;
let activeLobbyRoom: Room | undefined;
const lobbySecrets = new WeakMap<Room, string>();

export function getLobbySecret(room: Room) {
  return lobbySecrets.get(room);
}

/**
 * Odaya giris seceneklerine istemcinin tel surumunu ekler.
 *
 * Her `create`/`joinById`/`join` bunu kullaniyor: sunucu oyuncu ve isci
 * deltasini yalnizca bunu bildiren oturuma yolluyor, digerlerine (eski
 * istemci) o iki bolum tam gidiyor. `reconnect` secenek tasimiyor; sunucu
 * bayragi oturumun ilk girisinden hatirliyor.
 */
export function withWireCaps<T extends object>(options: T): T & { wireDelta: number } {
  return { ...options, wireDelta: WIRE_DELTA_PROTOCOL };
}

/**
 * Oda veya koltuk sirri: kurulumda bir kez uretiliyor, yeniden baglanma
 * kaydinda saklaniyor. Pencereden sonra oda kimligiyle donus bunu gostermek
 * zorunda; oda kimligi HUD'da yaziyor, ad ve operator kimseyi kanitlamiyor.
 */
export function createOwnerSecret() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Menuye donuste odadan izinli cikisin en uzun beklemesi; cikis sayfayi asla tutmuyor. */
export const ROOM_LEAVE_TIMEOUT_MS = 400;

/**
 * Odadan kendi istegiyle cikar (en iyi caba, kisa sureli).
 *
 * Sekme kapanmasi izinsiz cikis: sunucu yuvayi yeniden baglanma icin tutuyor
 * ve oda sinirda yer kapliyor. Oyuncu oyunu bitirirken izinli cikis
 * yollaniyor; herkes boyle cikinca sunucu odayi beklemeden kapatiyor. Soket
 * olu ya da yavassa zaman asimi bekliyor ve devam ediliyor.
 */
export async function leaveRoomQuietly(room: Room | undefined, timeoutMs = ROOM_LEAVE_TIMEOUT_MS) {
  if (!room) return;
  try {
    await Promise.race([
      Promise.resolve(room.leave(true)).catch(() => undefined),
      delay(timeoutMs)
    ]);
  } catch {
    // Kapanmis soket: cikacak bir sey yok.
  }
}

/** Explicit end and run report only. Menu suspension keeps the resume token. */
export function leaveMatchAndReload(
  room: Room | undefined,
  reload: () => void = () => window.location.reload(),
  timeoutMs = ROOM_LEAVE_TIMEOUT_MS
) {
  return leaveRoomAndForget(room, timeoutMs).finally(reload);
}

/**
 * Odadan izinli cikar ve o odanin kayitlarini siler (yeniden baglanma kaydi,
 * etkin lobi odasi). Kayitlar cikistan once siliniyor: yeni sayfa ya da menu
 * bu odaya donmeyi denemesin. Oyunu bitirme (`leaveMatchAndReload`) ve bekleme
 * odasindaki "Odadan ayrıl" ayni yoldan; ikincisi sayfayi yuklemiyor.
 */
export function leaveRoomAndForget(room: Room | undefined, timeoutMs = ROOM_LEAVE_TIMEOUT_MS) {
  if (room) {
    clearMatchReconnect(room.roomId);
    clearActiveLobbyRoom(room.roomId);
  }
  return leaveRoomQuietly(room, timeoutMs);
}

export function isSeatReservationExpiredError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.toLocaleLowerCase("en-US").includes("seat reservation expired");
}

/**
 * Sunucu ayni anda acik oda sinirinda: yeni oda kurulamadi. Gecici bir
 * durum, hata degil; menu metni oldugu gibi gosteriyor, oyun cubugu kisaltiyor.
 */
export function isServerFullError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.includes(SERVER_FULL_MESSAGE);
}

const SEAT_RESERVATION_RETRY_DELAYS_MS = [600, 1800];

const delay = (ms: number) => new Promise((resolve) => { window.setTimeout(resolve, ms); });

/**
 * Suresi dolmus koltuk rezervasyonunda yeniden dener.
 *
 * Rezervasyonun dolmasinin tipik sebebi sunucunun o an mesgul olmasi: uyuyan bir
 * Fly makinesi uyaniyor ya da deploy sirasinda makine degisiyor. Bu yuzden
 * denemeler arasinda beklemek sart -- eski surum aninda tekrar deniyordu ve
 * makine hala hazir olmadigi icin ayni pencereye ikinci kez carpiyordu.
 */
export async function retryExpiredSeatReservation<T>(operation: () => Promise<T>) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= SEAT_RESERVATION_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isSeatReservationExpiredError(error)) throw error;
      lastError = error;
      const wait = SEAT_RESERVATION_RETRY_DELAYS_MS[attempt];
      if (wait !== undefined) await delay(wait);
    }
  }
  throw lastError;
}

export function getSharedClient(serverUrl: string) {
  // Yerel kip (telefon paketi): oda cihazda, sunucu yok.
  const local = getLocalClient();
  if (local) return local;
  if (!sharedClient) {
    sharedClient = new Client(serverUrl);
  }

  return sharedClient;
}

export function setActiveLobbyRoom(room: Room | undefined, secret?: string) {
  if (room && secret) lobbySecrets.set(room, secret);
  activeLobbyRoom = room;
}

export function getActiveLobbyRoom() {
  return activeLobbyRoom;
}

export function clearActiveLobbyRoom(expectedRoomId?: string) {
  if (!activeLobbyRoom) {
    return;
  }

  if (!expectedRoomId || activeLobbyRoom.roomId === expectedRoomId) {
    activeLobbyRoom = undefined;
  }
}

/**
 * Suren macin yeniden baglanma kaydi.
 *
 * Sayfa yenilenince (ya da mobil tarayici sekmeyi oldurunce) bellekteki oda
 * ve yeniden baglanma anahtari kayboluyordu; geri donmenin tek yolu oda
 * listesiydi. Sunucu kopan oyuncunun yuvasini pencere boyunca ona ayiriyor,
 * yani anahtari olmayan oyuncu kendi yuvasina bu sure icinde donemiyordu.
 * Sekme kopyasi otomatik donus, cihaz kopyasi menuden devam icin.
 */
export type MatchReconnectRecord = {
  roomId: string;
  token: string;
  /** Kayitli macin kipi. */
  mode: "solo" | "online";
  characterId: string;
  /**
   * Odaya girerken kullanilan ad. Solo oda listede yok; pencere kapandiktan
   * sonra donen oyuncu odaya kimligiyle ve sahip sirriyla (`ownerSecret`)
   * giriyor. Eski kayitlarda yok.
   */
  playerName?: string;
  /** Random credential for this solo game or co-op seat. */
  ownerSecret?: string;
  mapScale: number;
  stage: number;
  savedAt: number;
  wave?: number;
  suspended?: boolean;
};

const MATCH_RECONNECT_KEY = "karayel:match-reconnect";
const MATCH_RECONNECT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function storeReconnect(record: MatchReconnectRecord) {
  try {
    window.sessionStorage.setItem(MATCH_RECONNECT_KEY, JSON.stringify(record));
  } catch { /* Private browsing can block storage. */ }
  try {
    // Another tab must never automatically take over a running game.
    window.localStorage.setItem(MATCH_RECONNECT_KEY, JSON.stringify({ ...record, suspended: true }));
  } catch { /* The session copy still supports reloads. */ }
}

export function saveMatchReconnect(room: Room, info: Omit<MatchReconnectRecord, "roomId" | "token" | "savedAt">) {
  if (!room.reconnectionToken) return;
  storeReconnect({ ...info, roomId: room.roomId, token: room.reconnectionToken, savedAt: Date.now() });
}

export function loadMatchReconnect(): MatchReconnectRecord | undefined {
  for (const source of ["sessionStorage", "localStorage"] as const) {
    try {
      const raw = window[source]?.getItem(MATCH_RECONNECT_KEY);
      if (!raw) continue;
      const record = JSON.parse(raw) as Partial<MatchReconnectRecord>;
      if (typeof record.token !== "string" || typeof record.roomId !== "string" || typeof record.characterId !== "string"
        || (record.mode !== "solo" && record.mode !== "online") || typeof record.savedAt !== "number"
        || Date.now() - record.savedAt > MATCH_RECONNECT_MAX_AGE_MS) {
        window[source].removeItem(MATCH_RECONNECT_KEY);
        continue;
      }
      return {
        roomId: record.roomId, token: record.token, mode: record.mode, characterId: record.characterId,
        playerName: typeof record.playerName === "string" ? record.playerName : undefined,
        ownerSecret: typeof record.ownerSecret === "string" ? record.ownerSecret : undefined,
        mapScale: typeof record.mapScale === "number" ? record.mapScale : 1,
        stage: typeof record.stage === "number" ? record.stage : 1,
        savedAt: record.savedAt,
        suspended: record.suspended === true,
        wave: Number.isSafeInteger(record.wave) && record.wave! > 0 ? record.wave : 1
      };
    } catch { /* Try the other copy. */ }
  }
}

export function clearMatchReconnect(expectedRoomId?: string) {
  for (const source of ["sessionStorage", "localStorage"] as const) {
    try {
      const storage = window[source];
      if (expectedRoomId) {
        const raw = storage.getItem(MATCH_RECONNECT_KEY);
        if (!raw || JSON.parse(raw)?.roomId !== expectedRoomId) continue;
      }
      storage.removeItem(MATCH_RECONNECT_KEY);
    } catch { /* Storage unavailable. */ }
  }
}

export async function suspendMatchAndReload(room?: Room, reload = () => window.location.reload()) {
  const record = loadMatchReconnect();
  if (record && room?.roomId === record.roomId) storeReconnect({ ...record, suspended: true });
  try {
    if (room) {
      clearActiveLobbyRoom(room.roomId);
      await Promise.race([room.leave(false), delay(ROOM_LEAVE_TIMEOUT_MS)]);
    }
  } catch { /* A dropped socket is already disconnected. */ }
  reload();
}

/**
 * Yeniden yuklemeden sonra suren maca donulen oda; sahne `create` yerine onu
 * kullaniyor. Kip kayittan: solo mac co-op rekoru olarak yazilmasin.
 */
let resumedMatch: { room: Room; mode: "solo" | "online"; ownerSecret?: string } | undefined;

/** Sahip sirri da tasiniyor: sahne kaydi yeniden yazarken onu korusun. */
export function setResumedMatch(room: Room, mode: "solo" | "online", ownerSecret?: string) {
  resumedMatch = { room, mode, ownerSecret };
}

export function takeResumedMatch() {
  const match = resumedMatch;
  resumedMatch = undefined;
  return match;
}

/** Try the live session before asking for a new room from a server checkpoint. */
export async function resumeSavedMatch(serverUrl: string, record: MatchReconnectRecord) {
  const client = getSharedClient(serverUrl);
  try {
    const room = await client.reconnect(record.token);
    // Sunucu eski anahtari tuketti. Sahne yeniyi ancak yuklenince yaziyor; o
    // arada yenilenen sayfa eski anahtarla kalir ve maca donemezdi.
    if (room.reconnectionToken) storeReconnect({ ...record, token: room.reconnectionToken, savedAt: Date.now() });
    return room;
  } catch {
    if (!record.ownerSecret) return undefined;
    const solo = record.mode === "solo";
    const options = {
      playerName: record.playerName, characterId: record.characterId,
      ownerSecret: record.ownerSecret, resumeSeat: !solo
    };
    try {
      return await client.joinById(record.roomId, withWireCaps(options));
    } catch {
      try {
        return await client.create("match", withWireCaps({
          ...options, autoStart: solo, resumeCheckpoint: true, resumeRoomId: record.roomId
        }));
      } catch (error) {
        if (error instanceof Error && /CHECKPOINT_MISSING|SEAT_UNAVAILABLE/.test(error.message)) {
          clearMatchReconnect(record.roomId);
        }
        return undefined;
      }
    }
  }
}
