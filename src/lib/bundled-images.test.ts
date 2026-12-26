import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bundledImageProps, bundledImages } from "./bundled-images.ts";

test("legacy photo URLs resolve to existing versioned WebP variants", () => {
  assert.equal(bundledImages.length, 7);
  for (const image of bundledImages) {
    for (const variant of [...image.photos, ...image.thumbnails]) {
      const file = readFileSync(new URL(`../../public${variant.url}`, import.meta.url));
      assert.equal(file.toString("ascii", 0, 4), "RIFF");
      assert.equal(file.toString("ascii", 8, 12), "WEBP");
    }
    assert.equal(bundledImageProps(image.legacyUrl).src, image.fullUrl);
    assert.deepEqual(bundledImageProps(image.fullUrl), bundledImageProps(image.legacyUrl));
    assert.deepEqual(bundledImageProps(image.legacyUrl, true), {
      src: image.thumbnailUrl,
      srcSet: image.thumbnails.map(({ url, width }) => `${url} ${width}w`).join(", "),
    });
  }
});

test("other recipe media URLs pass through unchanged", () => {
  for (const url of ["/images/custom.jpg", "https://example.com/photo.jpg"]) {
    assert.deepEqual(bundledImageProps(url), { src: url });
    assert.deepEqual(bundledImageProps(url, true), { src: url });
  }
});
