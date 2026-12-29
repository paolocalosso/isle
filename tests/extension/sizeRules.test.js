// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the open island's size as a share of its display.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {openSize} from '../../gnome-extension/src/sizeRules.js';

const LAPTOP = {width: 1366, height: 768};
const FRAME = 52;

test('half the display\'s height, header and bottom included', () => {
    const size = openSize(LAPTOP, {widthShare: 66, heightShare: 50, frame: FRAME});
    assert.equal(size.height + FRAME, 384);
    assert.equal(size.width, 902);
    assert.ok(size.roomy && size.zoom > 1.8 && size.zoom < 2);
});

test('never smaller than upstream, where nothing is zoomed', () => {
    assert.deepEqual(openSize(LAPTOP, {widthShare: 30, heightShare: 20, frame: FRAME}),
        {width: 600, height: 150, zoom: 1, roomy: false});
});

test('stays on the display, and the zoom has an end', () => {
    assert.equal(openSize(LAPTOP, {widthShare: 100, heightShare: 50, frame: FRAME}).width, 1334);
    assert.equal(openSize({width: 3840, height: 2160}, {widthShare: 90, heightShare: 80, frame: FRAME}).zoom, 2.4);
});

test('only taller or only wider zooms little or nothing', () => {
    assert.equal(openSize(LAPTOP, {widthShare: 90, heightShare: 20, frame: FRAME}).zoom, 1);
    assert.equal(openSize(LAPTOP, {widthShare: 30, heightShare: 80, frame: FRAME}).zoom, 1.25);
});
