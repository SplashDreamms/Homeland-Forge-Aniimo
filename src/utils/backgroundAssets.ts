import farmlandsPanoramaImg from '../assets/images/farmlands_panorama_1796478021594.webp';
import minesPanoramaImg from '../assets/images/mines_panorama_1796487939693.webp';
import woodlandsPanoramaImg from '../assets/images/woodlands_panorama_1796478022939.webp';

export const HOME_DESKTOP_BG_SRC = './assets/aistudio/image_0cb47ff1.webp';
export const HOME_DESKTOP_BG_FALLBACK_SRC = './assets/aistudio/image_0cb47ff1.png';
export const HOME_MOBILE_BG_SRC = './assets/aistudio/image_8aed75f8.webp';
export const HOME_MOBILE_BG_FALLBACK_SRC = './assets/aistudio/image_8aed75f8.png';
export const MOBILE_DRAWER_BG_SRC = './assets/aistudio/image_dfcf9b00.png';
export const MOBILE_MAIN_BG_SRC = './assets/aistudio/image_26b6f83c.png';
export const PLANNER_BOOK_BG_SRC = './assets/aistudio/image_61ecce66.webp';
export const REVIEW_BOOK_BG_SRC = './assets/aistudio/image_a76c7c06.webp';
export const ITEM_DETAIL_SHEET_BG_SRC = './assets/aistudio/image_bc38b7ae.webp';

export const STAR_WISH_ARTWORK_SRCS = [
  './assets/aistudio/image_01a08620.webp',
  './assets/aistudio/image_30c0ba48.webp',
  './assets/aistudio/image_be017825.webp',
  './assets/aistudio/image_9d8c175f.webp',
  './assets/aistudio/image_29b640f4.webp',
  './assets/aistudio/image_eef1de67.webp',
] as const;

export const EVOLUTION_PANORAMA_SRCS = [
  farmlandsPanoramaImg,
  minesPanoramaImg,
  woodlandsPanoramaImg,
] as const;

export const ANIIMO_PORTRAIT_SRCS = [
  './assets/aniimo/an_8a9c8ef3a7af14.webp',
  './assets/aniimo/an_3c2dc54da870a5.webp',
  './assets/aniimo/an_7066e671bdb5e5.webp',
  './assets/aniimo/an_d78f8047e9f808.webp',
  './assets/aniimo/an_fb45ee34a0ed50.webp',
  './assets/aniimo/an_bcb7bbb460cf7b.webp',
  './assets/aniimo/an_f5cc60bcd8e059.webp',
  './assets/aniimo/an_edc07a490ba6cb.webp',
  './assets/aniimo/an_a390bc06cfaf34.webp',
] as const;

const CORE_SYSTEM_ICON_SRCS = [
  './assets/icons/ic_7def2724d67456.webp',
  './assets/icons/ic_ce492a3783bfc0.webp',
  './assets/icons/ic_94e134d7081d08.webp',
  './assets/icons/ic_2fadea8ca664e1.webp',
  './assets/icons/ic_268beb2c7c16e3.webp',
  './assets/icons/ic_1e0c62d9249902.webp',
  './assets/icons/ic_d3eeec9ad2ca67.webp',
  './assets/icons/ic_dfba500533699d.webp',
  './assets/icons/ic_e00d4f2225844b.webp',
  './assets/icons/ic_efc89095e8259f.webp',
  './assets/icons/ic_14a56687de37e8.webp',
  './assets/icons/ic_d08e26d9b94c18.webp',
] as const;

const decodedCache = new Map<string, Promise<void>>();
const retainedImages: HTMLImageElement[] = [];

/**
 * Starts downloading and decoding an image asset once, caching the promise
 * and keeping a reference so the browser never evicts the decoded bitmap while
 * switching views.
 */
export function ensureBackgroundDecoded(src: string, timeoutMs = 2400): Promise<void> {
  if (!src || typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve();
  }
  const existing = decodedCache.get(src);
  if (existing) return existing;

  const loadPromise = new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const timer = window.setTimeout(finish, timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    retainedImages.push(img);

    const onReady = () => {
      window.clearTimeout(timer);
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };

    if (img.complete && img.naturalWidth > 0) {
      onReady();
    } else {
      img.onload = onReady;
      img.onerror = () => {
        window.clearTimeout(timer);
        finish();
      };
    }
  });

  decodedCache.set(src, loadPromise);
  return loadPromise;
}

function scheduleIdle(cb: () => void, timeout = 900): void {
  if (typeof window === 'undefined') return;
  const ric = (window as Window & {
    requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
  }).requestIdleCallback;
  if (typeof ric === 'function') {
    ric(cb, { timeout });
  } else {
    window.setTimeout(cb, 60);
  }
}

/**
 * Gently preloads and decodes batches of item/facility icon URLs on idle so
 * switching into any planner tab or catalog view renders icons without pop-in.
 */
export function warmAssetUrlBatch(urls: Iterable<string>, batchSize = 14): void {
  if (typeof window === 'undefined') return;
  const queue = Array.from(
    new Set(Array.from(urls).filter((u) => Boolean(u) && !decodedCache.has(u))),
  );
  if (queue.length === 0) return;

  let offset = 0;
  const step = () => {
    const slice = queue.slice(offset, offset + batchSize);
    offset += batchSize;
    Promise.all(slice.map((u) => ensureBackgroundDecoded(u, 4000))).then(() => {
      if (offset < queue.length) {
        scheduleIdle(step, 1200);
      }
    });
  };
  scheduleIdle(step, 800);
}

let secondaryWarmed = false;

/**
 * Eagerly preloads and decodes core book-stage background artworks right after
 * initial paint, then warms secondary plan backgrounds and Aniimo portraits on
 * idle so navigating to any plan never shows slow image pop-in.
 */
export function warmAllBackgroundArtworks(): void {
  if (typeof window === 'undefined') return;
  const isDesktop = window.innerWidth >= 768;
  void ensureBackgroundDecoded(isDesktop ? HOME_DESKTOP_BG_SRC : HOME_MOBILE_BG_SRC);
  if (!isDesktop) {
    void ensureBackgroundDecoded(MOBILE_DRAWER_BG_SRC);
    void ensureBackgroundDecoded(MOBILE_MAIN_BG_SRC);
  }
  void ensureBackgroundDecoded(PLANNER_BOOK_BG_SRC);
  void ensureBackgroundDecoded(REVIEW_BOOK_BG_SRC);

  if (secondaryWarmed) return;
  secondaryWarmed = true;

  scheduleIdle(() => {
    warmAssetUrlBatch(
      [
        ...EVOLUTION_PANORAMA_SRCS,
        ...STAR_WISH_ARTWORK_SRCS,
        ITEM_DETAIL_SHEET_BG_SRC,
        ...ANIIMO_PORTRAIT_SRCS,
        ...CORE_SYSTEM_ICON_SRCS,
      ],
      8,
    );
  }, 500);
}
