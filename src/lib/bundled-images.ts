// Versioned files are immutable. Bump the filename version when replacing a photo.
const VERSION = "v1";
const originals = {
  avocado_toast: 1200,
  elaboraciones: 1376,
  espresso_extraction: 1376,
  espresso_scale: 1200,
  flat_white: 896,
  limpieza_cocina: 1376,
  mise_en_place: 1376,
} as const;

const thumbnailWidths = [64, 128, 192];

function photoWidths(fullWidth: number) {
  return [480, 768, ...(fullWidth > 1024 ? [1024] : []), fullWidth];
}

function asset(name: string, width: number, thumbnail = false) {
  return `/images/${name}.${VERSION}-${thumbnail ? "thumb-" : ""}${width}.webp`;
}

export const bundledImages = Object.entries(originals).map(([name, fullWidth]) => ({
  legacyUrl: `/images/${name}.jpg`,
  fullUrl: asset(name, fullWidth),
  thumbnailUrl: asset(name, 128, true),
  photos: photoWidths(fullWidth).map(width => ({ width, url: asset(name, width) })),
  thumbnails: thumbnailWidths.map(width => ({ width, url: asset(name, width, true) })),
}));

// Stored recipe URLs continue to resolve to their original photo.
export function bundledImageProps(url: string, thumbnail = false) {
  const image = bundledImages.find(image => image.legacyUrl === url || image.fullUrl === url);
  if (!image) return { src: url };
  const variants = thumbnail ? image.thumbnails : image.photos;
  return {
    src: thumbnail ? image.thumbnailUrl : image.fullUrl,
    srcSet: variants.map(({ url, width }) => `${url} ${width}w`).join(", "),
  };
}
