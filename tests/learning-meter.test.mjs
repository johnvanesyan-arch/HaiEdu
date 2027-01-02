import test from 'node:test';
import assert from 'node:assert/strict';
import {chartScale, columnChart, meter} from '../web/learning-meter.mjs';

test('the scale is made of four equal whole steps and always holds the largest value', () => {
  assert.deepEqual(chartScale([0, 0]), {top: 4, steps: [4, 3, 2, 1, 0]});
  assert.deepEqual(chartScale([3]).top, 4);
  for (const largest of [1, 5, 9, 41, 352, 400, 401, 99999]) {
    const {top, steps} = chartScale([largest]);
    assert.ok(top >= largest && steps.every(Number.isInteger) && steps[0] === top, String(largest));
  }
});

test('a bar never leaves its track and names are written as text', () => {
  assert.match(meter(3, 4), /width:75\.0%.*3 \/ 4/);
  assert.match(meter(9, 4), /width:100\.0%/);
  assert.match(meter(0, 0), /width:0\.0%/);
  const chart = columnChart([{label: '<b>x</b>', value: 2}, {label: 'y', value: 0}], {name: 'n', labelHead: 'l', valueHead: 'v'});
  assert.ok(!chart.includes('<b>x</b>'));
  assert.equal(chart.match(/data-shown/g).length, 1, 'an empty last week carries no number');
});
