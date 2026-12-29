// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the open island closing as Hypr Motion closes windows.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {closeMotion, closingAt, curveAt, parseCurve} from '../../gnome-extension/src/closeRules.js';

const HYPR = {style: 'popin', curve: '0.4, 0, 0.2, 1', duration: 250, popin: 80, slidefade: 20};

test('a curve is read as Hypr Motion writes it, anything else is none', () => {
    assert.deepEqual(parseCurve('0.05, 0.9, 0.1, 1.05'), [0.05, 0.9, 0.1, 1.05]);
    for (const bad of ['', '1, 2, 3', '2, 0, 0, 1', 'a, b, c, d'])
        assert.equal(parseCurve(bad), null);
});

test('a curve goes from 0 to 1, straight when linear, past 1 when it overshoots', () => {
    assert.equal(curveAt([0.4, 0, 0.2, 1], 0), 0);
    assert.equal(curveAt([0.4, 0, 0.2, 1], 1), 1);
    assert.ok(Math.abs(curveAt([0, 0, 1, 1], 0.3) - 0.3) < 1e-6);
    assert.ok(curveAt([0.34, 1.56, 0.64, 1], 0.6) > 1);
});

test('popin shrinks and fades, from whole to gone', () => {
    const motion = closeMotion(HYPR);
    assert.equal(motion.duration, 250);
    assert.deepEqual(closingAt(motion, 0), {scale: 1, opacity: 255, slide: 0});
    const end = closingAt(motion, 1);
    assert.ok(Math.abs(end.scale - 0.8) < 1e-9);
    assert.equal(end.opacity, 0);
});

test('slide goes off the screen in full, slidefade part of the way as it fades', () => {
    assert.deepEqual(closingAt(closeMotion({...HYPR, style: 'slide'}), 1), {scale: 1, opacity: 255, slide: 1});
    assert.deepEqual(closingAt(closeMotion({...HYPR, style: 'slidefade'}), 1), {scale: 1, opacity: 0, slide: 0.2});
});

test('a plain fade without Hypr Motion, with GNOME\'s own close, or with motion reduced', () => {
    for (const motion of [closeMotion(null), closeMotion({...HYPR, style: 'default'}), closeMotion(HYPR, true)]) {
        assert.equal(motion.style, 'fade');
        assert.deepEqual(closingAt(motion, 1), {scale: 1, opacity: 0, slide: 0});
    }
});

test('an unreadable curve falls back to Hypr Motion\'s own', () => {
    assert.deepEqual(closeMotion({...HYPR, curve: 'x'}).curve, [0.4, 0, 0.2, 1]);
});
