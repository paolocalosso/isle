// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): which workspace dots the closed island shows beside its clock.
// Kept apart so tests run it anywhere (tests/).

/** The most dots shown; with more workspaces, those around the active one. */
export const MAX_DOTS = 8;

/** Whether any of a workspace's `windows` is its own: not one on every workspace, nor one no window list shows. */
export function isOccupied(windows) {
    return windows.some(window => !window.is_on_all_workspaces() && !window.skip_taskbar);
}

/** One entry per dot: its workspace's `index`, whether it is the `active` one, and whether it is `empty`, as
 * `hasWindows(index)` says; none with a single workspace (nothing to tell). */
export function workspaceDots(count, active, hasWindows) {
    if (!(count > 1))
        return [];
    const shown = Math.min(count, MAX_DOTS);
    const first = Math.min(count - shown, Math.max(0, active - Math.floor(shown / 2)));
    return Array.from({length: shown}, (_, i) => ({
        index: first + i,
        active: first + i === active,
        empty: !hasWindows(first + i),
    }));
}
