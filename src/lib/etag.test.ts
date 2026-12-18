import { test } from "node:test";
import assert from "node:assert/strict";
import { mesmaVersao } from "./etag";

test("mesmaVersao: compara o If-None-Match com o ETag da foto", () => {
  assert.equal(mesmaVersao(null, '"123"'), false);
  assert.equal(mesmaVersao('"123"', '"123"'), true);
  assert.equal(mesmaVersao('W/"123"', '"123"'), true);
  assert.equal(mesmaVersao('"999", "123"', '"123"'), true);
  assert.equal(mesmaVersao("*", '"123"'), true);
  assert.equal(mesmaVersao('"999"', '"123"'), false);
  assert.equal(mesmaVersao('"1234"', '"123"'), false);
});
