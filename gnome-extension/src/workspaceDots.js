// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the workspaces as dots beside the closed island's clock, the active one a
// longer, brighter pill, as on GNOME's own Activities button. A click on one goes to its workspace. One without
// windows is a ring.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {onUiScale, px} from './compat.js';
import {isOccupied, workspaceDots} from './workspaceRules.js';

/** A dot's width, the active one's, and the space between two, in CSS px . */
const DOT = 6, ACTIVE = 14, GAP = 4;
/** A dot's size under the pointer: within its own place to click (DOT + GAP), so nothing moves and 3 px stay free
 * to the next; even as DOT is, so it stays on whole pixels. */
const GROWN = 8;
/** How tall each dot's place to click is, in CSS px: most of the closed island; as wide as the dot and the space round it. */
const TARGET_HEIGHT = 24;
/** Opacity of a dot with windows, of an empty one's ring, and of either under the pointer. */
const FILLED = 150, EMPTY = 130, HOVERED = 230;
const CHANGE_MS = 200;

/** The row of dots; emits `dots-changed` when it shows, hides or takes another width. */
export const WorkspaceDots = GObject.registerClass({
    Signals: {'dots-changed': {}},
}, class WorkspaceDots extends St.Widget {
    /** Shown while `workspace-dots` is on in `settings` and there is more than one workspace. */
    _init(settings) {
        super._init({
            style_class: 'isle-workspace-dots',
            layout_manager: new Clutter.BoxLayout(),
            y_align: Clutter.ActorAlign.CENTER,
            visible: false,
            // `hover` while the pointer is on any of them: the island then waits with opening (see controller.js).
            reactive: true,
            track_hover: true,
        });
        this._settings = settings;
        this._manager = global.workspace_manager;
        /** What is drawn now, as `workspaceDots` gives it. */
        this._shown = [];
        this._managerChanged = [
            this._manager.connect('notify::n-workspaces', () => {
                this._watchWindows();
                this._update();
            }),
            ...['active-workspace-changed', 'workspaces-reordered']
                .map(signal => this._manager.connect(signal, () => this._update())),
        ];
        /** Each workspace and its signals' ids, and the update its windows asked for. */
        this._watched = new Map();
        this._later = 0;
        this._watchWindows();
        this._settingsChanged = settings.connect('changed::workspace-dots', () => this._update());
        // Sized from code, so sized again for another scale.
        onUiScale(this, () => this._build(this._shown), {now: false});
        this.connect('destroy', () => {
            this._managerChanged.forEach(id => this._manager.disconnect(id));
            this._watched.forEach((ids, workspace) => ids.forEach(id => workspace.disconnect(id)));
            if (this._later)
                global.compositor.get_laters().remove(this._later);
            this._settings.disconnect(this._settingsChanged);
        });
        this._update();
    }

    /** Follows windows coming to and leaving each workspace there is now. */
    _watchWindows() {
        const workspaces = new Set(Array.from({length: this._manager.n_workspaces}, (_, i) => this._manager.get_workspace_by_index(i)));
        for (const [workspace, ids] of this._watched) {
            if (workspaces.has(workspace))
                continue;
            ids.forEach(id => workspace.disconnect(id));
            this._watched.delete(workspace);
        }
        for (const workspace of workspaces) {
            if (!this._watched.has(workspace))
                this._watched.set(workspace, ['window-added', 'window-removed'].map(signal => workspace.connect(signal, () => this._updateSoon())));
        }
    }

    /** Once before the next frame: windows come and go many at a time, and a new one isn't all set up yet. */
    _updateSoon() {
        this._later ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._later = 0;
            this._update();
            return false;
        });
    }

    /** Draws the workspaces as they are: only another number of dots changes the row's width. */
    _update() {
        const dots = this._settings.get_boolean('workspace-dots')
            ? workspaceDots(this._manager.n_workspaces, this._manager.get_active_workspace_index(),
                index => isOccupied(this._manager.get_workspace_by_index(index).list_windows()))
            : [];
        if (dots.length !== this._shown.length) {
            this._build(dots);
            this.emit('dots-changed');
            return;
        }
        const before = this._shown;
        this._shown = dots;
        const animate = this.mapped && St.Settings.get().enable_animations;
        this.get_children().forEach((dot, i) => {
            if (dots[i].active !== before[i].active || dots[i].empty !== before[i].empty)
                this._paint(dot, dots[i], animate);
        });
    }

    /** Gives `dot` its look, gliding there if `animate`. */
    _paint(dot, {active, empty}, animate) {
        // The active one doesn't grow: a click there does nothing. It is never a ring: where you are reads first.
        const size = px(dot.hover && !active ? GROWN : DOT);
        const width = active ? px(ACTIVE) : size;
        const opacity = active ? 255 : dot.hover ? HOVERED : empty ? EMPTY : FILLED;
        if (empty && !active)
            dot.child.add_style_class_name('empty');
        else
            dot.child.remove_style_class_name('empty');
        const ease = {duration: CHANGE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD};
        for (const [actor, look] of [[dot, {width: px((active ? ACTIVE : DOT) + GAP)}], [dot.child, {width, height: size, opacity}]]) {
            Object.keys(look).forEach(property => actor.remove_transition(property));
            if (animate)
                actor.ease({...look, ...ease});
            else
                actor.set(look);
        }
    }

    /** Goes to the workspace of the dot in place `i`, as they are now. */
    _activate(i) {
        const {index, active} = this._shown[i] ?? {};
        if (index !== undefined && !active)
            this._manager.get_workspace_by_index(index)?.activate(global.get_current_time());
    }

    /** Makes the dots anew. The row's own width is set, so it stays still while one dot grows as another shrinks. */
    _build(dots) {
        this._shown = dots;
        this.destroy_all_children();
        dots.forEach((state, i) => {
            const dot = new St.Button({
                child: new St.Widget({style_class: 'isle-workspace-dot', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER}),
                height: px(TARGET_HEIGHT),
                accessible_name: `Workspace ${state.index + 1}`,
            });
            this._paint(dot, state, false);
            dot.connect('notify::hover', () => this._paint(dot, this._shown[i], true));
            dot.connect('clicked', () => this._activate(i));
            this.add_child(dot);
        });
        this.width = dots.length ? px((dots.length - 1) * DOT + ACTIVE + dots.length * GAP) : 0;
        this.visible = dots.length > 0;
    }
});
