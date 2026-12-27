// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

// The island's two looks, as Settings offers them and theme.js draws them.

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

import * as Theme from '../../gnome-extension/src/theme.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../gnome-extension');

test('the schema offers Black and Glass, Black by default', () => {
    const schema = readFileSync(resolve(root, 'schemas/org.gnome.shell.extensions.isle.gschema.xml'), 'utf8');
    const key = schema.match(/<key name="island-theme"[\s\S]*?<\/key>/)[0];
    assert.deepEqual([...key.matchAll(/<choice value="([^"]+)"\/>/g)].map(m => m[1]), ['black', 'glass']);
    assert.match(key, /<default>'black'<\/default>/);
});

test('glass shows what is behind it; black, and any name it doesn\'t know, is solid black', () => {
    Theme.setTheme('glass');
    assert.equal(Theme.translucent(), true);
    assert.ok(Theme.blur());
    for (const name of ['black', 'gnome', '']) {
        Theme.setTheme(name);
        assert.equal(Theme.translucent(), false);
        assert.equal(Theme.blur(), null);
        assert.deepEqual(Theme.fill(), [0, 0, 0, 1]);
    }
});

test('the glass tint runs from clear glass to dark smoked glass, still blurred', () => {
    // How light a mid-grey backdrop ends up, after the tone and the smoke (as glass.js draws it).
    const tone = () => {
        const b = Theme.blur(), [r, , , a] = Theme.fill();
        const toned = b.lo + b.span * 0.3 ** b.gamma;
        return toned * (1 - a) + r * a;
    };
    Theme.setTheme('glass', 0);
    const clear = [...Theme.fill()], light = tone();
    assert.ok(Theme.blur());
    Theme.setTheme('glass', 100);
    assert.ok(Theme.blur() && tone() < light * 0.7);
    Theme.setTheme('glass', 50);
    const mid = tone();
    Theme.setTheme('glass', 100);
    assert.ok(mid < light && mid > tone());
    Theme.setTheme('black', 100);
    assert.deepEqual(Theme.fill(), [0, 0, 0, 1]);
    Theme.setTheme('glass', 0);
    assert.deepEqual(Theme.fill(), clear);
});

test('a Trilands zone lends its colours where Isle has none of its own', () => {
    const zone = {fill: [0.2, 0.3, 0.4, 0.8], border: {color: [1, 0.5, 0], width: 2, sides: 'outline'}};
    Theme.setTheme('black');
    Theme.setExternal(zone);
    assert.deepEqual(Theme.fill(), [0.2, 0.3, 0.4, 0.8]);
    assert.deepEqual(Theme.solid(), [0.2, 0.3, 0.4]);
    assert.equal(Theme.edge(), null);
    assert.deepEqual(Theme.border(), zone.border);
    // Isle's own background and border, set in Settings, come first.
    Theme.setCustomBackground([0.1, 0.1, 0.1]);
    Theme.setCustomBorder({color: [0, 1, 0], width: 1, sides: 'bottom'});
    assert.deepEqual(Theme.fill(), [0.1, 0.1, 0.1, 1]);
    assert.equal(Theme.border().sides, 'bottom');
    Theme.setCustomBackground(null);
    Theme.setCustomBorder(null);
    // Off the Trilands bar, Isle's own look again.
    Theme.setExternal(null);
    assert.deepEqual(Theme.fill(), [0, 0, 0, 1]);
    assert.equal(Theme.border(), null);
    // A zone with no background of its own leaves the look's.
    Theme.setExternal({fill: null, border: null});
    assert.deepEqual(Theme.fill(), [0, 0, 0, 1]);
    Theme.setExternal(null);
});

test('on glass, the island opens from the bar\'s colour into the popups\' look', () => {
    const zone = {fill: [0.2, 0.3, 0.4, 0.8], border: null};
    const popup = {fill: [0.1, 0.2, 0.3, 0.25], radius: 20, brightness: 0.5};
    Theme.setTheme('glass');
    Theme.setExternal(zone);
    assert.deepEqual(Theme.fill(1), zone.fill);
    assert.equal(Theme.blur().opened, undefined);
    Theme.setPopup(popup);
    assert.deepEqual(Theme.fill(), zone.fill);
    Theme.fill(1).forEach((v, i) => assert.ok(Math.abs(v - popup.fill[i]) < 1e-9));
    assert.ok(Theme.fill(0.5)[3] > 0.25 && Theme.fill(0.5)[3] < 0.8);
    // Behind it only blurred and dimmed, no tone of Isle's.
    assert.deepEqual(Theme.blur().opened,
        {radius: 20, small: 1, large: 1, lo: 0, span: 0.5, gamma: 1, deep: 0, sheen: 0, glow: 0});
    // A background of one's own comes first, and black has nothing behind it to show.
    Theme.setCustomBackground([0.1, 0.1, 0.1]);
    assert.deepEqual(Theme.fill(1), Theme.fill());
    assert.equal(Theme.blur().opened, undefined);
    Theme.setCustomBackground(null);
    Theme.setTheme('black');
    assert.deepEqual(Theme.fill(1), zone.fill);
    assert.equal(Theme.blur(), null);
    Theme.setPopup(null);
    Theme.setExternal(null);
});

test('a border from the wallpaper takes its accent, else keeps its own colour', () => {
    Theme.setCustomBorder({color: [1, 1, 1], width: 2, sides: 'outline', fromWallpaper: true});
    assert.deepEqual(Theme.border().color, [1, 1, 1]);
    Theme.setWallpaperAccent([0.5, 0.25, 0]);
    assert.deepEqual(Theme.border().color, [0.5, 0.25, 0]);
    assert.equal(Theme.border().width, 2);
    // Not asked for: its own colour, whatever the wallpaper.
    Theme.setCustomBorder({color: [1, 1, 1], width: 2, sides: 'outline', fromWallpaper: false});
    assert.deepEqual(Theme.border().color, [1, 1, 1]);
    // No border of one's own: the accent alone draws none.
    Theme.setCustomBorder(null);
    assert.equal(Theme.border(), null);
    Theme.setWallpaperAccent(null);
});
