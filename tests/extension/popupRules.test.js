// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the look of Blur my Shell's popups, for the open island.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {popupLook} from '../../gnome-extension/src/popupRules.js';

const SETTINGS = {blur: true, override: true, custom: true, color: [0.1, 0.2, 0.3, 0.25], style: 0, sigma: 10, brightness: 0.5};

test('one\'s own colour, the blur twice sigma at the display\'s scale', () => {
    assert.deepEqual(popupLook(SETTINGS), {fill: [0.1, 0.2, 0.3, 0.25], radius: 20, brightness: 0.5});
    assert.equal(popupLook(SETTINGS, 2).radius, 40);
    assert.deepEqual(popupLook({...SETTINGS, color: [2, -1, 0, 1]}).fill, [1, 0, 0, 1]);
});

test('without one, its style\'s: none when transparent, else dark', () => {
    assert.deepEqual(popupLook({...SETTINGS, custom: false}).fill, [0, 0, 0, 0]);
    for (const style of [1, 2, 3])
        assert.equal(popupLook({...SETTINGS, custom: false, style}).fill[3], 0.22);
});

test('none when popups aren\'t blurred, or keep the theme\'s background', () => {
    assert.equal(popupLook({...SETTINGS, blur: false}), null);
    assert.equal(popupLook({...SETTINGS, custom: false, override: false}), null);
    assert.ok(popupLook({...SETTINGS, override: false}));
});
