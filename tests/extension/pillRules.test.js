// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the island as the centre zone of an Open Bar Trilands bar.
// `node --experimental-default-type=module --test tests/extension/*.test.js`.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {DETACH_GAP, detached, pillShape, zoneLook} from '../../gnome-extension/src/pillRules.js';

test('the pill takes the clock zone\'s place, height and corners', () => {
    assert.deepEqual(pillShape({top: 6, height: 30, radii: [15, 15, 15, 15]}), {top: 6, height: 30, crown: 15, radius: 15});
    // Each pair of corners as one, never past half the height.
    assert.deepEqual(pillShape({top: 4, height: 28, radii: [10, 20, 40, 0]}), {top: 4, height: 28, crown: 14, radius: 14});
    assert.deepEqual(pillShape({top: 4, height: 28, radii: [4, 8, 2, 0]}), {top: 4, height: 28, crown: 6, radius: 1});
    // No corners given: square; a box above the display's top sits at it.
    assert.deepEqual(pillShape({top: -3, height: 20}), {top: 0, height: 20, crown: 0, radius: 0});
});

test('a clock zone not laid out yet is no pill', () => {
    assert.equal(pillShape({top: 0, height: 0, radii: [8, 8, 8, 8]}), null);
    assert.equal(pillShape({top: 5, height: undefined}), null);
});

test('the zone\'s colours come as the island draws them', () => {
    const look = zoneLook({
        background: [51, 102, 153, 204],
        borders: [
            {width: 1, color: [255, 0, 0, 255]},
            {width: 2, color: [0, 255, 0, 255]},
            {width: 2, color: [0, 0, 255, 255]},
            {width: 0, color: [255, 255, 255, 255]},
        ],
    });
    assert.deepEqual(look.fill, [0.2, 0.4, 0.6, 0.8]);
    // The widest side's, the first of equals, round the whole outline.
    assert.deepEqual(look.border, {color: [0, 1, 0], width: 2, sides: 'outline'});
});

test('a see-through zone or one without a border lends neither', () => {
    assert.deepEqual(zoneLook({background: [10, 10, 10, 0], borders: [{width: 2, color: [255, 0, 0, 0]}]}),
        {fill: null, border: null});
    assert.deepEqual(zoneLook({}), {fill: null, border: null});
});

test('opened, the island comes away below the pill, rounded all round', () => {
    const pill = {top: 6, height: 30, crown: 15, radius: 15};
    assert.deepEqual(detached(pill, 200, 32, DETACH_GAP), {drop: 36, height: 236, radius: 32, crown: 32, shoulder: 0});
    // A short alert is a pill of its own.
    assert.deepEqual(detached(pill, 40, 28, 6), {drop: 36, height: 76, radius: 20, crown: 20, shoulder: 0});
});
