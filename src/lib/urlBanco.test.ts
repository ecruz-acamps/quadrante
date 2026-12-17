import { test } from "node:test";
import assert from "node:assert/strict";
import { urlDoBanco } from "./urlBanco";

test("banco SQLite: uma conexão (fila de gravação) e esperas maiores, sem mexer no que o .env já define", () => {
  assert.equal(urlDoBanco("file:./x.db"), "file:./x.db?connection_limit=1&pool_timeout=60&socket_timeout=15");
  assert.equal(urlDoBanco("file:./x.db?connection_limit=3"), "file:./x.db?connection_limit=3&pool_timeout=60&socket_timeout=15");
  assert.equal(urlDoBanco("file:/opt/a b/x.db?socket_timeout=30"), "file:/opt/a b/x.db?socket_timeout=30&connection_limit=1&pool_timeout=60");
  assert.equal(urlDoBanco(undefined), undefined);
  assert.equal(urlDoBanco("postgresql://h/db"), "postgresql://h/db");
});
