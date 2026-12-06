// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): follows Hypr Paper's wallpaper colours (see wallpaperRules.js).
//
// Hypr Paper's schema lives in its own folder, so it is loaded from there, whether or not it is enabled; till it is
// found (installed after Isle started), it is looked for again whenever an extension changes state.
// Signals: `changed`, when the colours change.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

import {accentFor, parseMonitorColors} from './wallpaperRules.js';

const UUID = 'hypr-paper@oprtorino.net';
const SCHEMA = 'org.gnome.shell.extensions.hypr-paper';
const KEY = 'monitor-colors';

/** Where Hypr Paper's compiled schema may be: its own folder, the user's, then the system's. */
function schemaDirs() {
    const dirs = [];
    const path = Main.extensionManager.lookup(UUID)?.path;
    if (path)
        dirs.push(GLib.build_filenamev([path, 'schemas']));
    dirs.push(GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell', 'extensions', UUID, 'schemas']));
    for (const dir of GLib.get_system_data_dirs())
        dirs.push(GLib.build_filenamev([dir, 'gnome-shell', 'extensions', UUID, 'schemas']));
    return dirs;
}

export class WallpaperColors extends Signals.EventEmitter {
    constructor() {
        super();
        this._settings = null;
        this._changedId = 0;
        this._colors = {};
        this._open();
        this._stateId = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension?.uuid === UUID && !this._settings && this._open())
                this.emit('changed');
        });
    }

    /** Whether Hypr Paper's colours can be read. */
    get available() {
        return this._settings !== null;
    }

    /** The accent of the wallpaper on `monitor` (one of GNOME's), RGB 0..1, or null. */
    accentFor(monitor) {
        return accentFor(this._colors, monitor, Main.layoutManager.monitors);
    }

    /** Opens Hypr Paper's settings if its schema can be found; whether it is open. */
    _open() {
        for (const dir of schemaDirs()) {
            if (!GLib.file_test(GLib.build_filenamev([dir, 'gschemas.compiled']), GLib.FileTest.EXISTS))
                continue;
            try {
                const source = Gio.SettingsSchemaSource.new_from_directory(dir, Gio.SettingsSchemaSource.get_default(), false);
                const schema = source.lookup(SCHEMA, false);
                if (!schema?.has_key(KEY))
                    continue;
                this._settings = new Gio.Settings({settings_schema: schema});
                this._changedId = this._settings.connect(`changed::${KEY}`, () => {
                    this._read();
                    this.emit('changed');
                });
                this._read();
                return true;
            } catch (e) {
                console.warn(`Isle: Hypr Paper's schema in ${dir}: ${e.message}`);
            }
        }
        return false;
    }

    _read() {
        this._colors = parseMonitorColors(this._settings?.get_string(KEY));
    }

    destroy() {
        this.disconnectAll();
        Main.extensionManager.disconnect(this._stateId);
        if (this._settings && this._changedId)
            this._settings.disconnect(this._changedId);
        this._settings = null;
        this._colors = {};
    }
}
