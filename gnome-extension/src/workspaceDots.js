// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): the workspaces as dots beside the closed island's clock, the active one a
// longer, brighter pill, as on GNOME's own Activities button.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {onUiScale, px} from './compat.js';
import {workspaceDots} from './workspaceRules.js';

/** A dot's width, the active one's, and the space between two, in CSS px (their height is in the stylesheet). */
const DOT = 6, ACTIVE = 14, GAP = 4;
const DIMMED = 115;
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
        });
        this._settings = settings;
        this._manager = global.workspace_manager;
        /** What is drawn now, as `workspaceDots` gives it. */
        this._shown = [];
        this._managerChanged = ['notify::n-workspaces', 'active-workspace-changed', 'workspaces-reordered']
            .map(signal => this._manager.connect(signal, () => this._update()));
        this._settingsChanged = settings.connect('changed::workspace-dots', () => this._update());
        // Sized from code, so sized again for another scale.
        onUiScale(this, () => this._build(this._shown), {now: false});
        this.connect('destroy', () => {
            this._managerChanged.forEach(id => this._manager.disconnect(id));
            this._settings.disconnect(this._settingsChanged);
        });
        this._update();
    }

    /** Draws the workspaces as they are: only another number of dots changes the row's width. */
    _update() {
        const dots = this._settings.get_boolean('workspace-dots')
            ? workspaceDots(this._manager.n_workspaces, this._manager.get_active_workspace_index())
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
            if (dots[i] === before[i])
                return;
            const look = this._lookOf(dots[i]);
            dot.remove_transition('width');
            dot.remove_transition('opacity');
            if (animate)
                dot.ease({...look, duration: CHANGE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            else
                dot.set(look);
        });
    }

    /** Makes the dots anew. The row's own width is set, so it stays still while one dot grows as another shrinks. */
    _build(dots) {
        this._shown = dots;
        this.destroy_all_children();
        this.layout_manager.spacing = px(GAP);
        for (const active of dots) {
            const dot = new St.Widget({style_class: 'isle-workspace-dot', y_align: Clutter.ActorAlign.CENTER});
            dot.set(this._lookOf(active));
            this.add_child(dot);
        }
        this.width = dots.length ? px((dots.length - 1) * (DOT + GAP) + ACTIVE) : 0;
        this.visible = dots.length > 0;
    }

    /** The width and opacity of a dot. */
    _lookOf(active) {
        return {width: px(active ? ACTIVE : DOT), opacity: active ? 255 : DIMMED};
    }
});
