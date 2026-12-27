import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoStore } from './demo-store.ts';

test('trajni link evidentira narudžbu povezanu s repertoarom i dopušta obradu statusa', () => {
  const demo = createDemoStore(() => 0);
  assert.equal(demo.submit('drugi-bend', 'Noćni valcer').status, 404);
  assert.equal(demo.submit('harmonika-cg', '   ').status, 400);
  const result = demo.submit('harmonika-cg', '  nocni   valcer ');
  assert.equal(result.status, 201);
  const order = demo.snapshot().orders[0];
  assert.equal(order.title, 'nocni valcer');
  assert.equal(order.songId, 'valcer');
  assert.equal(demo.changeStatus(order.id, 'played'), false);
  assert.equal(demo.changeStatus(order.id, 'accepted'), true);
  assert.equal(demo.changeStatus(order.id, 'played'), false);
  assert.equal(demo.snapshot().orders[0].status, 'accepted');
});

test('privremeno ograničenje važi samo za valjane narudžbe i ističe nakon minute', () => {
  let now = 0;
  const demo = createDemoStore(() => now);
  for (let n = 0; n < 5; n++) {
    assert.equal(demo.submit('harmonika-cg', `Pjesma ${n}`).status, 201);
  }
  assert.equal(demo.submit('harmonika-cg', 'Još jedna pjesma').status, 429);
  now = 60_000;
  assert.equal(demo.submit('harmonika-cg', 'Još jedna pjesma').status, 201);
});
