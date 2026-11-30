import test from "node:test";
import assert from "node:assert/strict";
import { catalogueImageUrl, photoError } from "../src/data/tryOnAssets.mjs";

test("catalogue try-on sources are restricted to local JPEG, PNG and WebP assets", () => {
  const origin = "http://127.0.0.1:5177";
  assert.equal(catalogueImageUrl("/images/catalogue/terracotta-tee.jpg", origin), origin + "/images/catalogue/terracotta-tee.jpg");
  for (const source of ["https://other.example/garment.jpg", "//other.example/garment.jpg", "/images/../api/account.jpg", "/images/private.svg", "/images/garment.jpg?redirect=other", "/images/garment.jpg#fragment", "data:image/jpeg;base64,example", undefined]) {
    assert.equal(catalogueImageUrl(source, origin), null);
  }
});

test("photo selection rejects invalid type, empty images and images above 5 MB", () => {
  assert.equal(photoError({ type: "image/jpeg", size: 5 * 1024 * 1024 }), "");
  assert.equal(photoError({ type: "image/png", size: 500 }), "");
  assert.equal(photoError({ type: "image/webp", size: 500 }), "");
  assert.match(photoError({ type: "image/svg+xml", size: 500 }), /JPEG/);
  assert.match(photoError({ type: "image/png", size: 0 }), /Choose/);
  assert.match(photoError({ type: "image/png", size: 5 * 1024 * 1024 + 1 }), /5 MB/);
});
