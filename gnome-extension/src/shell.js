// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 zickrian

// Integration with GNOME Shell itself: the top bar, the volume/brightness
// OSD and keyboard state. Everything here is undone in `destroy()`.

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

import {clutterBackend, uiScale} from './compat.js';
import {normalized, restyle} from './panelStyle.js';
import {pillShape, zoneLook} from './pillRules.js';

// The bar's colour (glass 0% to black 100%) is a declaration in its inline style, which other extensions write
// too: Isle edits only its own (panelStyle.js) and puts it back if another extension takes it out.
/** More changes of the bar's style than this in a second are a fight with another extension. */
const MAX_RESTYLES_PER_SECOND = 5;
/** Below this opacity (%) the bar's text needs its shadow to read on the wallpaper. */
const SHADOW_BELOW = 50;
/** Style class keeping the bar's text white in GNOME's light style too. */
const BAR_CLASS = 'isle-panel';
/** Style class giving the glass bar's text a shadow to read on any wallpaper. */
const GLASS_BAR_CLASS = 'isle-glass-bar';
/** Style class making the top bar slimmer; see stylesheet.css. */
const COMPACT_BAR_CLASS = 'isle-compact-bar';
/** Style class making the top bar as tall as the closed island. */
const NOTCH_BAR_CLASS = 'isle-notch-bar';
/** The space left below the island inside the bar (Settings): the island is this much shorter, the bar
 * keeps its height, so its other buttons stay centred (#14). */
const GAP_PX = 4;
/** The primary (usually left) mouse button, as Clutter numbers it. */
const PRIMARY_BUTTON = 1;
/** A window whose top is this close below the bar (in px) reaches it: maximized, tiled or moved up there. */
export const REACH_PX = 5;
/** Looked again once a window's animation is over (minimizing, closing), as some signals come as it starts. */
const WINDOW_SETTLE_MS = 400;
/** Open Bar's class on the top bar in its Trilands style: three floating islands, the clock's in the middle. */
const TRILANDS_CLASS = 'trilands';

// Restyles the top bar around the island (black or glass) and hides the clock and its calendar menu.
// Signals: `height-changed`, `style-changed` (`blendsIn` or `floating` may have changed), `calendar-requested`
// (Super+V), `pill-changed` (floating: the clock zone's place or look changed; see `pill` and `zoneLook`).
// In Open Bar's Trilands style the bar is Open Bar's: Isle leaves its colour, height and classes alone, and the
// closed island takes the place of the clock's zone (see pillRules.js).
export class TopBar extends Signals.EventEmitter {
    /** Hides the clock at once; Super+V comes to Isle unless Settings leaves it to GNOME. */
    constructor(settings) {
        super();
        this._settings = settings;
        /** Every declaration Isle has put in the bar's style, normalized: to tell them from another's. */
        this._own = new Set();
        this._toggle = () => this.emit('calendar-requested');
        this._dateMenu = Main.panel.statusArea.dateMenu;
        this._dateMenu.opacity = 0;
        this._dateMenu.reactive = false;

        this._settingsChanged = [
            ...['top-bar-style', 'top-bar-opacity', 'island-theme'].map(key => settings.connect(`changed::${key}`, () => {
                this._yielded = false;
                const blended = this._blended;
                this._syncWindowWatch(false);
                this._applyStyle();
                // Only black all the way changes where the island sits; the shades between just restyle the bar.
                if (this.blendsIn !== blended)
                    this.emit('style-changed');
            })),
            settings.connect('changed::compact-top-bar', () => this._applyStyle()),
            settings.connect('changed::top-bar-black-with-windows', () => this._syncWindowWatch()),
            settings.connect('changed::island-in-top-bar', () => this._applyStyle()),
            // The bar keeps its height: the island is laid out again for its own.
            settings.connect('changed::notch-gap', () => {
                const gap = this._gap;
                this._applyStyle();
                if (this._gap !== gap)
                    this.emit('height-changed');
            }),
        ];
        this._applyStyle();
        this._styleChanged = Main.panel.connect('notify::style', () => this._onPanelStyle());
        this._windowWatch = [];
        this._syncWindowWatch();
        // GNOME 50 and later drag a maximized window from the bar with any button: after a right click on the bar
        // the window followed the pointer (#27). Only the primary button, as up to GNOME 49; given back on disable.
        this._dragGesture = Main.panel._clickGesture ?? null;
        this._dragButtonWas = this._dragGesture?.required_button ?? null;
        if (this._dragButtonWas === 0)
            this._dragGesture.required_button = PRIMARY_BUTTON;

        this._heightChanged = Main.panel.connect('notify::height', () => this.emit('height-changed'));

        // Open Bar turns Trilands on and off by the bar's classes; the clock's zone moves with its margins and
        // height, and takes its colours from Open Bar's stylesheet (and from the wallpaper's, through Hypr Paper).
        this._floating = this.floating;
        this._pillKey = null;
        this._pillLater = 0;
        const queuePill = () => this._queuePill();
        this._pillWatch = [
            [Main.panel, Main.panel.connect('notify::style-class', () => this._onPanelClasses())],
            [Main.panel, Main.panel.connect('notify::allocation', queuePill)],
            [Main.layoutManager.panelBox, Main.layoutManager.panelBox.connect('notify::allocation', queuePill)],
            // Local patch (OPR): looked at again once the bar is back at rest (see `_checkPill`).
            [Main.layoutManager.panelBox, Main.layoutManager.panelBox.connect('notify::y', queuePill)],
            [Main.layoutManager.panelBox, Main.layoutManager.panelBox.connect('notify::mapped', queuePill)],
            // Local patch (OPR): Open Bar may show and hide the middle zone by itself (see `zone`).
            ...['translation-y', 'scale-x', 'opacity'].map(property =>
                [Main.panel._centerBox, Main.panel._centerBox.connect(`notify::${property}`, queuePill)]),
            [this._dateMenu, this._dateMenu.connect('notify::allocation', queuePill)],
            [this._dateMenu, this._dateMenu.connect('style-changed', queuePill)],
        ];

        // The calendar shortcut opens the island instead, and the hidden clock's menu is closed again
        // should anything else open it; unless Super+V is left to GNOME (Settings).
        this._superVChanged = settings.connect('changed::super-v', () => this._syncCalendar());
        this._pagesChanged = settings.connect('changed::hidden-pages', () => this._syncCalendar());
        this._syncCalendar();
        this._menuChanged = this._dateMenu.menu.connect('open-state-changed', (menu, open) => {
            if (open && !this._clockShown && this._superVIsIsle)
                menu.close();
        });
    }

    /** In stage pixels; it changes with the compact and notch styles. */
    get height() {
        return Main.panel.height;
    }

    /** Whether the bar is Open Bar's Trilands: the closed island is then the pill in the middle of it. */
    get floating() {
        return Main.panel.has_style_class_name(TRILANDS_CLASS);
    }

    /** Floating, the clock zone the closed island takes the place of (pillRules.js `pillShape`), its `top` from
     * the top of `monitor`; null when it is not laid out (or not floating). */
    pill(monitor) {
        if (!this.floating || !monitor || !this._dateMenu.get_stage())
            return null;
        // Local patch (OPR): hidden or sliding (Hide Top Bar), the clock zone's size and style may be stale: what
        // it was at rest stays, for every reader (the island closing while the bar is away included).
        let zone = this._atRest || !this._restZone ? null : this._restZone;
        if (!zone) {
            // Where it rests: not where another extension (Hide Top Bar) slides the bar for a moment. Local patch
            // (OPR): Hide Top Bar eases the box's y, not its translation, so the whole slide comes off (`barOffset`).
            const [, slid] = this._dateMenu.get_transformed_position();
            const [, height] = this._dateMenu.get_transformed_size();
            const node = this._dateMenu.peek_theme_node();
            const radii = node
                ? [St.Corner.TOPLEFT, St.Corner.TOPRIGHT, St.Corner.BOTTOMRIGHT, St.Corner.BOTTOMLEFT].map(corner =>
                    node.get_border_radius(corner))
                : [];
            zone = {y: slid - this.barOffset, height, radii};
            if (this._atRest)
                this._restZone = zone;
        }
        return pillShape({top: zone.y - monitor.y, height: zone.height, radii: zone.radii});
    }

    /** Local patch (OPR): whether the bar is shown and at rest, so the clock zone can be measured. */
    get _atRest() {
        const {scale, opacity} = this.zone;
        return Main.layoutManager.panelBox.mapped && this.barOffset >= 0 && scale === 1 && opacity === 255;
    }

    /** Local patch (OPR): how far (stage px, 0 or less) another extension has slid the bar up from where it rests at
     * the top of the primary display: Hide Top Bar eases the box's y, others its translation, Open Bar the middle
     * zone alone. */
    get barOffset() {
        const box = Main.layoutManager.panelBox;
        const rest = Main.layoutManager.primaryMonitor?.y ?? 0;
        return Math.min(0, box.get_transformed_position()[1] - rest + this.zone.slide);
    }

    /** Local patch (OPR): how Open Bar has the middle zone of a Trilands bar, which it shows and hides on its own, as
     * Hypr Motion moves windows: `slide` (px, 0 in place, a bar's height up when away), `scale` and `opacity`. */
    get zone() {
        const box = Main.panel._centerBox;
        return this.floating
            ? {slide: box.translation_y, scale: box.scale_x, opacity: box.opacity}
            : {slide: 0, scale: 1, opacity: 255};
    }

    /** Floating, the clock zone's colours as Open Bar styles it (pillRules.js `zoneLook`); null otherwise. */
    get zoneLook() {
        if (!this.floating)
            return null;
        // Local patch (OPR): as `pill`, what it was at rest while the bar is away.
        if (!this._atRest && this._restLook !== undefined)
            return this._restLook;
        const node = this._dateMenu.peek_theme_node();
        if (!node)
            return null;
        const rgba = color => [color.red, color.green, color.blue, color.alpha];
        const sides = [St.Side.TOP, St.Side.RIGHT, St.Side.BOTTOM, St.Side.LEFT];
        const look = zoneLook({
            background: rgba(node.get_background_color()),
            borders: sides.map(side => ({width: node.get_border_width(side), color: rgba(node.get_border_color(side))})),
        });
        if (this._atRest)
            this._restLook = look;
        return look;
    }

    /** Open Bar may have turned Trilands on or off: the bar is restyled, and the island laid out again. */
    _onPanelClasses() {
        const floating = this.floating;
        if (floating === this._floating)
            return;
        this._floating = floating;
        this._restZone = null; // Local patch (OPR): measured again
        this._restLook = undefined;
        this._yielded = false;
        this._syncWindowWatch(false);
        this._applyStyle();
        this._pillKey = null;
        this.emit('style-changed');
    }

    /** Looks at the clock zone once the frame is laid out (never in the middle of a layout), telling of a change. */
    _queuePill() {
        if (this._pillLater || !this.floating)
            return;
        this._pillLater = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._pillLater = 0;
            this._checkPill();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Tells of a change in the clock zone's height, place from the top, corners or colours; not of its width,
     * which is Isle's own (`reserveWidth`). */
    _checkPill() {
        if (!this.floating)
            return;
        // Local patch (OPR): hidden or sliding, `pill` and `zoneLook` give what they were at rest: nothing to tell.
        if (!this._atRest)
            return;
        const monitor = Main.layoutManager.primaryMonitor;
        const key = JSON.stringify([this.pill(monitor), this.zoneLook]);
        if (key === this._pillKey)
            return;
        this._pillKey = key;
        this.emit('pill-changed');
    }

    /** The space below the closed island inside the bar, in stage pixels: part of `height`. */
    get gap() {
        return this._gap * uiScale();
    }

    /** Super+V opens Isle's clipboard, unless left to GNOME or the Shelf page is left out. */
    get _superVIsIsle() {
        return this._settings.get_string('super-v') === 'isle' && !this._settings.get_strv('hidden-pages').includes('shelf');
    }

    /** Takes the calendar shortcut over, or gives it back, as the settings now say. */
    _syncCalendar() {
        if (!this._superVIsIsle) {
            this._restoreToggle();
        } else if (Main.panel.toggleCalendar !== this._toggle) {
            // Another extension's own, put back when Isle stops (GNOME's is the prototype's).
            this._priorToggle = Object.hasOwn(Main.panel, 'toggleCalendar') ? Main.panel.toggleCalendar : null;
            Main.panel.toggleCalendar = this._toggle;
        }
    }

    /** Undoes Isle's toggleCalendar, unless another extension has set its own since. */
    _restoreToggle() {
        if (Main.panel.toggleCalendar !== this._toggle)
            return;
        if (this._priorToggle)
            Main.panel.toggleCalendar = this._priorToggle;
        else
            delete Main.panel.toggleCalendar;
    }

    /** The bar's opacity in %: Settings' slider, else as the older Glass (0) or Black (100) choice says. */
    get opacity() {
        if (this._settings.get_user_value('top-bar-opacity'))
            return this._settings.get_int('top-bar-opacity');
        return this._settings.get_string('top-bar-style') === 'black' ? 100 : 0;
    }

    /** The bar's opacity in % as shown: black while a window reaches it, if Settings say so. */
    get _shownOpacity() {
        // Open Bar's own colours on a Trilands bar.
        if (this.floating)
            return null;
        return this._windowAtBar ? 100 : this.opacity;
    }

    /** Follows the windows while Settings turn the bar black beside them (a see-through or grey bar), else
     * nothing; then shows the bar as they are, unless `show` is false. */
    _syncWindowWatch(show = true) {
        const wanted = this._settings.get_boolean('top-bar-black-with-windows') && this.opacity < 100 && !this.floating;
        if (wanted && !this._windowWatch.length) {
            const sync = () => this._onWindowsChanged();
            this._windowWatch = [
                [global.display, ['restacked', 'grab-op-end', 'workareas-changed', 'window-entered-monitor',
                    'window-left-monitor']],
                [global.window_manager, ['size-changed', 'minimize', 'unminimize', 'map', 'destroy']],
                [global.workspace_manager, ['active-workspace-changed']],
                [Main.overview, ['showing', 'hidden']],
            ].flatMap(([source, signals]) => signals.map(signal => [source, source.connect(signal, sync)]));
        } else if (!wanted) {
            this._unwatchWindows();
        }
        this._windowAtBar = wanted && windowReachesBar();
        if (show)
            this._syncColor();
    }

    /** Lets go of the windows' signals. */
    _unwatchWindows() {
        this._windowWatch.forEach(([source, id]) => source.disconnect(id));
        this._windowWatch = [];
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._settleId = 0;
    }

    /** A window came, went, moved or changed size: the bar as they are now, and again once it has settled. */
    _onWindowsChanged() {
        this._showWindowAtBar();
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._settleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, WINDOW_SETTLE_MS, () => {
            this._settleId = 0;
            this._showWindowAtBar();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Recolours the bar only when a window starts or stops reaching it. */
    _showWindowAtBar() {
        const atBar = windowReachesBar();
        if (atBar === this._windowAtBar)
            return;
        this._windowAtBar = atBar;
        this._syncColor();
    }

    /** Whether the bar is as black as the island; otherwise the island hangs from the screen's top edge.
     * A glass island never is. */
    get blendsIn() {
        return !this.floating && this.opacity >= 100 && this._settings.get_string('island-theme') === 'black';
    }

    /** Keeps the top bar's centre clear for the island. */
    reserveWidth(width) {
        this._dateMenu.set_width(Math.ceil(width));
    }

    /** Shows GNOME's own clock in the top bar while the island is on another display. */
    set clockShown(shown) {
        this._clockShown = shown;
        this._dateMenu.opacity = shown ? 255 : 0;
        this._dateMenu.reactive = shown;
        if (shown)
            this._dateMenu.set_width(-1);
        else if (this._superVIsIsle)
            this._dateMenu.menu.close();
    }

    /** Colour and style classes from the settings; remembers `blendsIn` to spot a change. */
    _applyStyle() {
        this._blended = this.blendsIn;
        this._syncColor();
        // A Trilands bar is Open Bar's: its height, text and hover colours too.
        const floating = this.floating;
        const inBar = this._settings.get_boolean('island-in-top-bar') && !floating;
        this._gap = inBar && this._settings.get_boolean('notch-gap') ? GAP_PX : 0;
        // The bar's height changes with these; `height-changed` re-lays out the island.
        setStyleClasses(Main.panel, {
            [BAR_CLASS]: !floating,
            [COMPACT_BAR_CLASS]: this._settings.get_boolean('compact-top-bar') && !floating,
            [NOTCH_BAR_CLASS]: inBar,
            [GLASS_BAR_CLASS]: this.opacity < SHADOW_BELOW && !floating,
        });
    }

    // Another extension that sets the bar's style too would undo Isle's rule each time Isle set it, in a
    // loop that keeps the shell busy: past a few times a second, Isle gives way until the setting changes.
    _onPanelStyle() {
        // Isle's own write, or one that kept Isle's colour (however spelt or ordered): no fight.
        if (this._yielded || this._writing || this._wantedStyle() === Main.panel.get_style())
            return;
        const now = GLib.get_monotonic_time();
        this._restyles = (this._restyles ?? []).filter(at => now - at < 1e6);
        this._restyles.push(now);
        if (this._restyles.length > MAX_RESTYLES_PER_SECOND) {
            this._yielded = true;
            console.warn('Isle: another extension keeps changing the top bar\'s style; Isle stops setting its colour');
            return;
        }
        this._syncColor();
    }

    /** Black at `opacity` %, as a declaration; null for none (the theme's colour). */
    _barRule(opacity) {
        if (opacity === null)
            return null;
        if (opacity <= 0)
            return 'background-color: transparent';
        return opacity >= 100 ? 'background-color: #000000' : `background-color: rgba(0, 0, 0, ${opacity / 100})`;
    }

    /** The bar's style with Isle's colour at `opacity`, the rest of it left alone: the current one itself when
     * Isle's colour is already in effect there. */
    _wantedStyle(opacity = this._shownOpacity) {
        const rule = this._barRule(opacity);
        if (rule)
            this._own.add(normalized(rule));
        return restyle(Main.panel.get_style(), rule ? [rule] : [], text => this._own.has(text));
    }

    /** Sets Isle's colour, leaving the rest of the style alone; writes nothing when it is in effect already. */
    _syncColor(opacity = this._shownOpacity) {
        const wanted = this._wantedStyle(opacity);
        if (wanted === Main.panel.get_style())
            return;
        // It notifies at once: not counted as another extension's change (see `_onPanelStyle`).
        this._writing = true;
        try {
            Main.panel.set_style(wanted);
        } finally {
            this._writing = false;
        }
    }

    /** Gives the bar, clock and calendar shortcut back as GNOME had them. */
    destroy() {
        // Tell no one about changes made while tearing down.
        this.disconnectAll();
        this._settingsChanged.forEach(id => this._settings.disconnect(id));
        Main.panel.disconnect(this._heightChanged);
        Main.panel.disconnect(this._styleChanged);
        this._pillWatch.forEach(([source, id]) => source.disconnect(id));
        this._pillWatch = [];
        if (this._pillLater)
            global.compositor.get_laters().remove(this._pillLater);
        this._pillLater = 0;
        this._unwatchWindows();
        if (this._dragButtonWas === 0 && this._dragGesture.required_button === PRIMARY_BUTTON)
            this._dragGesture.required_button = 0;
        this._dateMenu.menu.disconnect(this._menuChanged);
        this._settings.disconnect(this._superVChanged);
        this._settings.disconnect(this._pagesChanged);
        this._restoreToggle();

        // No colour of Isle's: the theme's again.
        this._syncColor(null);
        setStyleClasses(Main.panel, {
            [BAR_CLASS]: false, [COMPACT_BAR_CLASS]: false, [NOTCH_BAR_CLASS]: false, [GLASS_BAR_CLASS]: false,
        });
        this._dateMenu.set_width(-1);
        this._dateMenu.opacity = 255;
        this._dateMenu.reactive = true;
    }
}

/** Whether an app's window on the active workspace reaches the top bar on the main display; not in the overview,
 * nor with the bar hidden (under a fullscreen window). */
function windowReachesBar() {
    if (!Main.panel.mapped)
        return false;
    const bottom = Main.panel.get_transformed_position()[1] + Main.panel.height;
    return windowAtTop(Main.layoutManager.primaryMonitor, bottom + REACH_PX * uiScale());
}

/** Whether an app's window on the active workspace and `monitor` (across `[left, right]` if given) has its top above
 * `reach` (stage px); never in the overview, where the windows are not as they lie. */
export function windowAtTop(monitor, reach, [left, right] = [-Infinity, Infinity]) {
    if (!monitor || Main.overview.visible)
        return false;
    const workspace = global.workspace_manager.get_active_workspace();
    return global.get_window_actors().some(({meta_window: window}) => {
        const rect = window?.get_frame_rect();
        return rect && window.get_window_type() === Meta.WindowType.NORMAL && !window.minimized &&
            !window.is_skip_taskbar() && window.get_monitor() === monitor.index && window.located_on_workspace(workspace) &&
            window.showing_on_its_workspace() && rect.y < reach && rect.x < right && rect.x + rect.width > left;
    });
}

// Adds or removes each of `classes` ({name: on}) in one change: each change restyles the whole bar at once.
function setStyleClasses(actor, classes) {
    const current = (actor.get_style_class_name() ?? '').split(/\s+/).filter(Boolean);
    const kept = current.filter(name => !(name in classes));
    const wanted = [...kept, ...Object.keys(classes).filter(name => classes[name])];
    if (wanted.length !== current.length || wanted.some(name => !current.includes(name)))
        actor.set_style_class_name(wanted.join(' ') || null);
}

// Routes GNOME's volume and brightness OSDs to `handler`; if it returns false, GNOME shows its own.
// GNOME 46–48: `show(monitorIndex, icon, label, level, maxLevel)`; 49: `show(icon, label, levels)`, plus `showAll()`.
export class OsdHook {
    /** Wraps whichever of `show` and `showAll` this GNOME has. */
    constructor(handler) {
        const manager = Main.osdWindowManager;
        this._manager = manager;
        const self = this;
        const perMonitor = typeof manager.showAll === 'function';
        const adapters = perMonitor
            ? {
                show: (icon, label, levels) => {
                    const {level, maxLevel} = levels?.[Main.layoutManager.primaryIndex] ??
                        Object.values(levels ?? {}).find(Boolean) ?? {};
                    return handler(icon, label, level, maxLevel);
                },
                showAll: (icon, label, level, maxLevel) => handler(icon, label, level, maxLevel),
            }
            : {
                show: (_monitorIndex, icon, label, level, maxLevel) => handler(icon, label, level, maxLevel),
            };
        this._hooks = Object.entries(adapters).map(([name, handled]) => {
            const original = manager[name];
            // Left in place under another extension's wrapper once Isle stops: then it only passes through.
            const hook = function (...args) {
                // Isle failing must not take GNOME's own OSD with it.
                try {
                    if (!self._destroyed && handled(...args))
                        return;
                } catch (e) {
                    console.warn(`Isle: could not show the OSD: ${e.message}`);
                }
                original.apply(this, args);
            };
            // Set when another extension wrapped it before us.
            const ownOriginal = Object.hasOwn(manager, name) ? original : null;
            manager[name] = hook;
            return {name, hook, ownOriginal};
        });
    }

    /** Stops handling; GNOME shows its own OSD again. */
    destroy() {
        this._destroyed = true;
        // Only undo our own overrides; another extension may have wrapped
        // them since. GNOME's methods live on the prototype.
        for (const {name, hook, ownOriginal} of this._hooks) {
            if (this._manager[name] !== hook)
                continue;
            if (ownOriginal)
                this._manager[name] = ownOriginal;
            else
                delete this._manager[name];
        }
    }
}

/** Emits `caps-lock` (on) when Caps Lock is turned on or off. */
export class KeyboardWatcher extends Signals.EventEmitter {
    /** Starts from the current state, so only a change is emitted. */
    constructor() {
        super();
        this._keymap = clutterBackend().get_default_seat().get_keymap();
        this._capsLock = this._keymap.get_caps_lock_state();
        this._keymapChanged = this._keymap.connect('state-changed', () => {
            const capsLock = this._keymap.get_caps_lock_state();
            if (capsLock !== this._capsLock) {
                this._capsLock = capsLock;
                this.emit('caps-lock', capsLock);
            }
        });
    }

    /** Stops watching the keymap. */
    destroy() {
        // Tell no one about changes made while tearing down.
        this.disconnectAll();
        this._keymap.disconnect(this._keymapChanged);
    }
}
