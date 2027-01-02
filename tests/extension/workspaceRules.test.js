// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the workspace dots beside the closed island's clock.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {MAX_DOTS, isOccupied, workspaceDots} from '../../gnome-extension/src/workspaceRules.js';

const none = () => false;

test('a workspace without windows is empty, the active one too', () => {
    assert.deepEqual(workspaceDots(3, 2, index => index === 1).map(dot => dot.empty), [true, false, true]);
    // Past the first dots too: each asks for its own workspace.
    assert.deepEqual(workspaceDots(20, 19, index => index === 18).filter(dot => !dot.empty).map(dot => dot.index), [18]);
});

test('windows on every workspace or in no window list leave it empty', () => {
    const window = (sticky, skipped) => ({is_on_all_workspaces: () => sticky, skip_taskbar: skipped});
    assert.equal(isOccupied([]), false);
    assert.equal(isOccupied([window(true, false), window(false, true)]), false);
    assert.equal(isOccupied([window(true, false), window(false, false)]), true);
});

test('one dot per workspace, the active one marked', () => {
    const dots = workspaceDots(4, 1, none);
    assert.deepEqual(dots.map(dot => dot.index), [0, 1, 2, 3]);
    assert.deepEqual(dots.map(dot => dot.active), [false, true, false, false]);
});

test('none with a single workspace', () => {
    assert.deepEqual(workspaceDots(1, 0, none), []);
});

test('with many workspaces, always the most dots and the active one among them', () => {
    for (let active = 0; active < 20; active++) {
        const dots = workspaceDots(20, active, none);
        assert.equal(dots.length, MAX_DOTS);
        assert.deepEqual(dots.filter(dot => dot.active).map(dot => dot.index), [active]);
    }
    assert.equal(workspaceDots(20, 0, none)[0].active, true);
    assert.equal(workspaceDots(20, 19, none)[MAX_DOTS - 1].active, true);
});
