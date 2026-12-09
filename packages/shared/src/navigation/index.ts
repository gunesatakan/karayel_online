/**
 * Kor gezinme.
 *
 * Dusmanlar haritanin tamamini bilmiyor. Cikisa dogru korlemesine yuruyorlar;
 * onlerine bir sey cikinca duvari tutup dolasiyorlar. Bu, en kisa yolu bulmaz --
 * amac da bu degil. Amac dusmanin bildigi kadarini kullanmasi.
 *
 * Bunun bilinen tuzagi sonsuz salinim: hafizasiz bir "sagi mi solu mu" karari
 * ayni hucrede hep ayni sonucu verir ve dusman iki kare arasinda gidip gelir.
 * Cozum karara iki sey eklemek:
 *
 *   1. Hangi ele tutundugu, ilk temasta secilir ve **sabit kalir**.
 *   2. Duvari tutmaya nerede baslandigi.
 *
 * Duvar ancak dusman **takildigi satirin altina inebilecegi** anda birakilir.
 * Bu, her dolasma turunun bir oncekinden daha asagida bittigi anlamina gelir;
 * satir sayisi sonlu oldugu icin salinim da sonlu olur.
 *
 * Once Pledge'in donus sayaci denendi ve tahtada calismadi: sayac sifira
 * dondugunde birakma kurali, sinirsiz duzlemde engeli dolasmayi garanti eder
 * ama harita kenarlari da kapali oldugu icin dusman kendi oyun alaninin
 * cevresini dolanip sayaci tam tura tasiyor ve gedigi gormeden "cikis yok"
 * diyordu.
 *
 * Kapali alan yine yerel olarak anlasiliyor: dusman duvari tutmaya basladigi
 * hucreden ayni yone ikinci kez cikmaya kalkiyorsa tam bir cevrim kapanmistir.
 * Grid yuruyusunde durum (hucre, yon) ciftinden ibaret oldugu icin bu kesin:
 * ayni cift ayni adimlari dogurur, yani o duvarin cevresinde asagi acilan
 * hicbir gedik yok. Dusman o an kirmaya baslar.
 *
 * Yalnizca hucreye bakmak yetmiyor -- dusman engeli dolasirken basladigi
 * hucreden baska bir yonle gecebilir ve gedik hala ilerideyken bosuna kirmaya
 * baslardi.
 *
 * **Hedef.** Ilk surumde cikis hep asagidaydi (alt satir). Artik dusman bir
 * usse yuruyor ve us haritanin herhangi bir yerinde olabiliyor (`BlindGoal`).
 * Serbest yuruyus hedefe dogru (mesafeyi azaltan yonler). Duvar turu ise
 * eski kuralin kendisi, yalnizca turun **ekseninde**: eksen ilk temastaki
 * tercih yonu (eskiden hep asagi). Yana kaymak serbest, eksenin tersi en
 * geride; duvar, dusman eksende takildigi cizginin otesine adim atabildigi
 * an birakiliyor. Eski kural bunun ozel hali (eksen hep asagi), birebir.
 *
 * Yalniz "hedefe daha yakin" kurali yetmiyordu: gedik takilma noktasindan
 * yana dogru uzaktaysa gedigin otesi Manhattan olcusuyle daha uzak cikiyor,
 * dusman gedikten gecmeyip duvari kiriyordu; yana kaymayi "uzaklasma"
 * saymak da onu takildigi yere geri itip kisa bir cevrime sokuyordu.
 *
 * Sonluluk: tek eksende eski ispat aynen gecerli (her tur cizginin
 * otesinde bitiyor). Eksen turdan tura degisebildigi icin turlarin
 * girisindeki mesafe izleniyor; `BLIND_STRICT_AFTER_TOURS` tur ust uste
 * yeni bir en iyi giris olmadan gecerse gezgin kesin kurala geciyor: duvari
 * yalnizca girisinden daha yakina adim atabilecegi an birakiyor. Mesafe
 * asagi dogru sinirli bir tamsayi; her tur bir oncekinden yakinda bitiyor ya
 * da cevrim tespiti kirma karari veriyor.
 */

/** 0 asagi, 1 sag, 2 yukari, 3 sol. Saat yonunde. */
export type BlindHeading = 0 | 1 | 2 | 3;

export const BLIND_DIRECTIONS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 0, row: 1 },
  { col: 1, row: 0 },
  { col: 0, row: -1 },
  { col: -1, row: 0 }
];

/** Eski kuralin (cikis asagida) tercih yonu: asagi. */
export const BLIND_PREFERRED_HEADING: BlindHeading = 0;

/**
 * Gezginin hedefi.
 *
 * `distance`: hucrenin hedefe kalan mesafesi; yalnizca karsilastiriliyor,
 * kucuk olan yakin. Tamsayi olmali ve asagi dogru sinirli (sonluluk bunu
 * kullaniyor). `toward`: hucreden mesafeyi azaltan yonler, en iyisi once;
 * bos dizi hedefteyiz demek.
 */
export type BlindGoal = {
  distance: (col: number, row: number) => number;
  toward: (col: number, row: number) => BlindHeading[];
  /**
   * Gelismeyen turlardan sonra kesin kurala gecilebilir mi. Us hedefinde
   * evet; eski "asagi" kuralinda hayir: o kural birebir korunuyor (itilen
   * dusman ayni satira tekrar toslasa da eski siralama).
   */
  strictFallback?: boolean;
};

/** Eski kural: cikis alt satir. Mesafe satirin tersi, tek yaklasan yon asagi. */
export const BLIND_DOWN_GOAL: BlindGoal = {
  distance: (_col, row) => -row,
  toward: () => [BLIND_PREFERRED_HEADING]
};

/**
 * Dikdortgen hedef (us). Mesafe dikdortgene Manhattan uzakligi; yaklasan
 * yonler once kalan farki buyuk olan eksen, esitlikte dikey.
 */
export function createBlindRectGoal(rect: { colMin: number; colMax: number; rowMin: number; rowMax: number }): BlindGoal {
  return {
    distance: (col, row) => {
      const dx = col < rect.colMin ? rect.colMin - col : col > rect.colMax ? col - rect.colMax : 0;
      const dy = row < rect.rowMin ? rect.rowMin - row : row > rect.rowMax ? row - rect.rowMax : 0;
      return dx + dy;
    },
    toward: (col, row) => {
      const dx = col < rect.colMin ? rect.colMin - col : col > rect.colMax ? col - rect.colMax : 0;
      const dy = row < rect.rowMin ? rect.rowMin - row : row > rect.rowMax ? row - rect.rowMax : 0;
      const horizontal: BlindHeading | undefined = dx === 0 ? undefined : col < rect.colMin ? 1 : 3;
      const vertical: BlindHeading | undefined = dy === 0 ? undefined : row < rect.rowMin ? 0 : 2;
      if (horizontal === undefined) return vertical === undefined ? [] : [vertical];
      if (vertical === undefined) return [horizontal];
      return dx > dy ? [horizontal, vertical] : [vertical, horizontal];
    },
    strictFallback: true
  };
}

export type BlindHand = "left" | "right";

export type BlindNavigatorState = {
  mode: "seek" | "wall";
  hand: BlindHand;
  heading: BlindHeading;
  /** Duvari tutmaya baslanan hucre; kapali cikis hafizasi bunu kullanir. */
  entryCol: number;
  entryRow: number;
  entryHeading: BlindHeading;
  /**
   * Bu duvar turunda gorulen (hucre, yon) ciftleri.
   *
   * Cevrim tespiti buradan okunuyor: ayni hucreye ayni yonle ikinci kez
   * varmak, sonrasinin birebir tekrar edecegi anlamina gelir -- durum
   * (hucre, yon) ciftinden ibaret oldugu icin bu kesin.
   *
   * Once yalnizca **giris** cifti sorulurdu ve bu, gezginin engelin cevresini
   * eksiksiz dolastigi varsayimina dayaniyordu: el kurali bunu garanti eder,
   * cunku duvari hic birakmaz. Yon siralamasi "cikistan uzaklastiran yon en
   * geriye" kuralini alinca o garanti dustu -- gezgin bir kosede duvari
   * birakip baska bir cevrime girebiliyor ve giris hucresine hic donmuyordu.
   * Olculdu: kapali bir haritada eski sira 31 adimda kirmaya basliyordu,
   * yeni sira 400 adim sonra hala donuyordu.
   *
   * Cift kumesi varsayimdan bagimsiz: hangi yoldan olursa olsun kapanan her
   * cevrim yakalanir. Kume duvar turuyla birlikte dogar ve duvar birakilinca
   * olur; buyuklugu hucre sayisinin dort katiyla sinirli.
   */
  seen?: Set<string>;
  /**
   * Turun ekseni: ilk temastaki tercih yonu. Yoksa (eski kayit, elle kurulan
   * durum) o anki tercih yonu; eski kuralda hep asagi.
   */
  axis?: BlindHeading;
  /** Tur girislerinde gorulen en kucuk hedef mesafesi. */
  bestEntry?: number;
  /** En iyi giristen beri ust uste gelismeyen tur sayisi. */
  stagnantTours?: number;
  /** Kesin kural: duvar yalnizca girisinden daha yakina birakiliyor. */
  strict?: boolean;
};

/** Bu kadar tur ust uste yeni en iyi giris olmadan gecerse kesin kurala gecilir. */
export const BLIND_STRICT_AFTER_TOURS = 4;

export type BlindStepResult =
  | { kind: "move"; col: number; row: number; state: BlindNavigatorState }
  /** Yol kapali: verilen hucredeki engel kirilmali. */
  | { kind: "attack"; col: number; row: number; state: BlindNavigatorState };

export function createBlindNavigatorState(hand: BlindHand = "left", heading: BlindHeading = BLIND_PREFERRED_HEADING): BlindNavigatorState {
  return { mode: "seek", hand, heading, entryCol: -1, entryRow: -1, entryHeading: heading };
}

function turn(heading: BlindHeading, delta: number): BlindHeading {
  return (((heading + delta) % 4) + 4) % 4 as BlindHeading;
}

function step(from: { col: number; row: number }, heading: BlindHeading) {
  const direction = BLIND_DIRECTIONS[heading];
  return { col: from.col + direction.col, row: from.row + direction.row };
}

/** Ekranda sola donus. Yon dizisi saat yonunun tersine siralandigi icin +1. */
function handTurn(hand: BlindHand) {
  return hand === "left" ? 1 : -1;
}

/**
 * Duvari tutarken denenecek yonler.
 *
 * Sol elle tutmak, once sola donmeyi denemek demek: duvar solda kalir ve
 * dusman ic koseyi kesmeden dolanir. Sag el bunun aynasi. Sira her zaman
 * "ele dogru, duz, ters ele, geri".
 */
function flipHand(hand: BlindHand): BlindHand {
  return hand === "left" ? "right" : "left";
}

/** Ilk temasta o elin baktigi yan (tercih yonune gore) acik mi. */
function isSideOpen(
  from: { col: number; row: number },
  hand: BlindHand,
  preferredHeading: BlindHeading,
  isOpen: (col: number, row: number) => boolean
) {
  const side = step(from, turn(preferredHeading, -handTurn(hand)));
  return isOpen(side.col, side.row);
}

/**
 * Duvari tutarken denenecek yonlerin sirasi.
 *
 * Taban sira el kuralinin kendisi: "ele dogru, duz, ters ele, geri".
 *
 * Uzerine tek bir kural biniyor: **cikistan uzaklastiran yon en geriye.**
 * Bu kural ilk temasta zaten vardi -- duvara toslayan dusman yanlardan biri
 * acikken yukari tirmanmiyordu -- ama yalnizca ilk adimda. Sonraki adimlarda
 * el kurali "duz" secenegini yanlardan once deniyordu, yani yukari giden bir
 * dusman sagi ya da solu acikken tirmanmaya devam ediyordu. Oyuncu bunu
 * gorup surunun tamamini yukari dogru bir cebe yollayabiliyordu.
 *
 * Yukari cikmak hala mesru: acik hicbir yan yokken tek cikis odur.
 *
 * Siralama yalnizca **ilk uc** secenek arasinda yapiliyor; geri donus her
 * zaman en sonda kaliyor. Geri donusu one almak salinimin ta kendisi olurdu:
 * dar bir dikey koridorda yukari giden dusman, yukarisi acikken bile
 * geldigi yere doner, oradan yine yukari cikar ve iki kare arasinda sonsuza
 * kadar gidip gelir. Olculdu: koridor testi tam bu yuzden dustu.
 */
function wallFollowOrder(heading: BlindHeading, hand: BlindHand, isReceding: (heading: BlindHeading) => boolean): BlindHeading[] {
  const toHand = handTurn(hand);
  const forward: BlindHeading[] = [turn(heading, toHand), heading, turn(heading, -toHand)];
  return [
    ...forward.filter((candidate) => !isReceding(candidate)),
    ...forward.filter((candidate) => isReceding(candidate)),
    turn(heading, 2)
  ];
}

/**
 * Bir adim.
 *
 * `isOpen` hucrenin gecilebilir olup olmadigini soyler; kapali hucre duvar,
 * yapi ya da tur boyunca yasaklanmis bir cikmaz sokak olabilir -- gezinme
 * acisindan ucu de aynidir.
 */
export function stepBlindNavigator(
  from: { col: number; row: number },
  state: BlindNavigatorState,
  isOpen: (col: number, row: number) => boolean,
  pickHand: () => BlindHand = () => "left",
  goal: BlindGoal = BLIND_DOWN_GOAL,
  /**
   * Capraz adim (yalnizca serbest yuruyuste). Verilirse ve hedef iki eksende
   * de uzaktaysa dusman merdiven gibi zikzak cizmek yerine capraz yuruyor;
   * soru "aradaki iki kare ve capraz kare acik mi, kose kesilmiyor mu".
   * Eski kuralda (tek yaklasan yon) hic sorulmuyor.
   */
  isDiagonalOpen?: (col: number, row: number) => boolean
): BlindStepResult {
  const toward = goal.toward(from.col, from.row);
  // Hedefteyiz: adim yok. Oda sizintiyi bundan once yakaliyor; burasi emniyet.
  if (toward.length === 0) {
    return { kind: "move", col: from.col, row: from.row, state: { ...state, mode: "seek", seen: undefined } };
  }
  const preferredHeading = toward[0];
  const preferred = step(from, preferredHeading);

  // Serbest yuruyus: on acikken hep hedefe dogru (eski kuralda asagi).
  if (state.mode === "seek") {
    if (toward.length > 1 && isDiagonalOpen) {
      const diagonal = step(step(from, toward[0]), toward[1]);
      if (isDiagonalOpen(diagonal.col, diagonal.row)) {
        return { kind: "move", col: diagonal.col, row: diagonal.row, state: { ...state, heading: preferredHeading } };
      }
    }
    for (const heading of toward) {
      const target = step(from, heading);
      if (isOpen(target.col, target.row)) {
        return { kind: "move", col: target.col, row: target.row, state: { ...state, heading } };
      }
    }

    // Ilk temas: el burada seciliyor ve birakilana kadar degismiyor. Her adimda
    // yeniden secmek, kacinmaya calistigimiz salinimin ta kendisi olurdu.
    // Duvar ele denk gelecek sekilde donulur. Bu yapilmazsa "once ele dogru
    // dene" kurali ilk adimda duvardan uzaklasan yone bakar ve dusman duvari
    // takip etmek yerine yanindan savrulur.
    //
    // Secilen yan kapaliysa el degistirilir.
    //
    // El kuralinin siradaki secenegi **yukari**: duvari sol elle tutan ve solu
    // kapali bulan dusman saga degil geriye tirmaniyordu. Yani duvara toslayan
    // surunun yarisi cikistan uzaklasiyordu, oysa acik olan tek yan sagdi.
    // Yukari cikmak duvari dolasmanin mesru bir parcasi, ama daha ilk temasta
    // degil: o an yanlardan biri aciksa dogru cevap her zaman o yan.
    let hand = pickHand();
    if (!isSideOpen(from, hand, preferredHeading, isOpen) && isSideOpen(from, flipHand(hand), preferredHeading, isOpen)) {
      hand = flipHand(hand);
    }
    const entryHeading = turn(preferredHeading, -handTurn(hand));
    // Tur sayaci: giris en iyiden yakin degilse bir tur daha gelismeden gecti.
    const entryDistance = goal.distance(from.col, from.row);
    const improved = state.bestEntry === undefined || entryDistance < state.bestEntry;
    const stagnantTours = improved ? 0 : (state.stagnantTours ?? 0) + 1;
    const wallState: BlindNavigatorState = {
      mode: "wall",
      hand,
      heading: entryHeading,
      entryCol: from.col,
      entryRow: from.row,
      entryHeading,
      seen: new Set(),
      axis: preferredHeading,
      bestEntry: improved ? entryDistance : state.bestEntry,
      stagnantTours,
      strict: goal.strictFallback === true && (state.strict === true || stagnantTours >= BLIND_STRICT_AFTER_TOURS)
    };
    // Giris adiminda cevrim aranmaz: cift zaten burada kuruluyor. Cift, umut
    // edilen yonle degil **fiilen secilen** yonle kurulur; kenardan baslayan
    // dusmanda umut edilen yon harita disina bakar, o yon hic secilemez ve
    // cevrim tespiti sonsuza kadar sessiz kalirdi.
    const entered = followWall(from, wallState, isOpen, preferred, true, goal);
    return { ...entered, state: { ...entered.state, entryHeading: entered.state.heading } };
  }

  // Duvari birakma sarti: hedefe yaklastiran bir adim acik ve ya turun
  // ekseninde takilma cizgisinin otesine geciyor (eski kural: takildigi
  // satirin altina iniyor) ya da hedefe girisinden daha yakin. Daha geride
  // birakmak ayni engele tekrar tosladigi icin salinima donerdi. Kesin
  // kuralda yalnizca ikincisi.
  const axis = state.axis ?? preferredHeading;
  const entryDistance = goal.distance(state.entryCol, state.entryRow);
  for (const heading of toward) {
    const target = step(from, heading);
    const crossed = !state.strict && heading === axis && isBeyondEntryLine(target, state, axis);
    if ((crossed || goal.distance(target.col, target.row) < entryDistance) && isOpen(target.col, target.row)) {
      return {
        kind: "move",
        col: target.col,
        row: target.row,
        // Duvar birakildi: tur bitti, hafizasi da bitmeli. Tasinsaydi bir
        // sonraki turun mesru adimlari cevrim sanilirdi.
        state: { ...state, mode: "seek", heading, seen: undefined }
      };
    }
  }

  return followWall(from, state, isOpen, preferred, false, goal);
}

/** Hedef hucre turun ekseninde, takilma cizgisinin otesinde mi. */
function isBeyondEntryLine(target: { col: number; row: number }, state: BlindNavigatorState, axis: BlindHeading) {
  switch (axis) {
    case 0: return target.row > state.entryRow;
    case 2: return target.row < state.entryRow;
    case 1: return target.col > state.entryCol;
    default: return target.col < state.entryCol;
  }
}

function followWall(
  from: { col: number; row: number },
  state: BlindNavigatorState,
  isOpen: (col: number, row: number) => boolean,
  preferred: { col: number; row: number },
  justEntered: boolean,
  goal: BlindGoal
): BlindStepResult {
  const seen = state.seen ?? new Set<string>();
  // Turun ekseninin tersi (eski kuralda yukari) en geriye; yana kaymak serbest.
  // Kesin kuralda saf el kurali: gezgin engelin her yuzunde duvara yapisik
  // kalmali (ussun obur yanindaki yuzde "eksenin tersi" duvarin kendisi;
  // onu geriye atmak gezgini engelden koparip haritada dolastiriyordu).
  const receding = turn(state.axis ?? goal.toward(from.col, from.row)[0] ?? BLIND_PREFERRED_HEADING, 2);
  const isReceding = (heading: BlindHeading) => !state.strict && heading === receding;

  for (const heading of wallFollowOrder(state.heading, state.hand, isReceding)) {
    const target = step(from, heading);
    if (!isOpen(target.col, target.row)) {
      continue;
    }

    const next: BlindNavigatorState = { ...state, mode: "wall", heading, seen };
    const key = `${target.col}:${target.row}:${heading}`;

    // Cevrim kapandi: ayni hucreye ayni yonle ikinci kez variliyor, yani
    // bundan sonrasi birebir tekrar edecek. Bu yoldan cikis yok, kirmali.
    if (!justEntered && seen.has(key)) {
      return { kind: "attack", col: preferred.col, row: preferred.row, state: next };
    }

    seen.add(key);
    return { kind: "move", col: target.col, row: target.row, state: next };
  }

  // Dort yon de kapali: kirmaktan baska secenek yok.
  return { kind: "attack", col: preferred.col, row: preferred.row, state };
}
