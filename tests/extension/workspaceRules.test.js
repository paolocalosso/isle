// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the workspace dots beside the closed island's clock.

import assert from 'node:assert/strict';
import {test} from 'node:test';

import {MAX_DOTS, workspaceDots} from '../../gnome-extension/src/workspaceRules.js';

test('one dot per workspace, the active one marked', () => {
    assert.deepEqual(workspaceDots(4, 1), [false, true, false, false]);
});

test('none with a single workspace', () => {
    assert.deepEqual(workspaceDots(1, 0), []);
});

test('with many workspaces, always the most dots and the active one among them', () => {
    for (let active = 0; active < 20; active++) {
        const dots = workspaceDots(20, active);
        assert.equal(dots.length, MAX_DOTS);
        assert.equal(dots.filter(Boolean).length, 1);
    }
    assert.equal(workspaceDots(20, 0)[0], true);
    assert.equal(workspaceDots(20, 19)[MAX_DOTS - 1], true);
});
