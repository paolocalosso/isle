// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the wallpaper's colour from Hypr Paper, for the island's border.
// `node --experimental-default-type=module --test tests/extension/*.test.js`.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {accentFor, parseMonitorColors} from '../../gnome-extension/src/wallpaperRules.js';

const LEFT = {x: 0, y: 0, width: 1920, height: 1080};
const RIGHT = {x: 1920, y: 0, width: 1920, height: 1200};

test('Hypr Paper\'s colours are read, anything else is none', () => {
    assert.deepEqual(parseMonitorColors('{"idx:0": [1, 2, 3]}'), {'idx:0': [1, 2, 3]});
    for (const text of ['', null, 'nope', '[1, 2]', 'null'])
        assert.deepEqual(parseMonitorColors(text), {});
});

test('each display has its wallpaper\'s accent, by geometry, else by its place from the left', () => {
    const colors = {'1920x1080@0,0': [255, 0, 0], 'idx:1': [0, 51, 255]};
    assert.deepEqual(accentFor(colors, LEFT, [RIGHT, LEFT]), [1, 0, 0]);
    assert.deepEqual(accentFor(colors, RIGHT, [RIGHT, LEFT]), [0, 0.2, 1]);
});

test('no colour for a display Hypr Paper doesn\'t know, or a broken entry', () => {
    assert.equal(accentFor({}, LEFT, [LEFT]), null);
    assert.equal(accentFor({'idx:0': [1, 2]}, LEFT, [LEFT]), null);
    assert.equal(accentFor({'idx:0': [1, 2, 3]}, null, [LEFT]), null);
    // Out of range values are held to 0..255.
    assert.deepEqual(accentFor({'idx:0': [300, -5, '51']}, LEFT, [LEFT]), [1, 0, 0.2]);
});
