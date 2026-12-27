// SPDX-License-Identifier: GPL-3.0-or-later
// Local customisation (not upstream): reads another extension's settings.
//
// Its schema lives in its own folder, so it is loaded from there, whether or not the extension is enabled.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

/** Where the compiled schema of extension `uuid` may be: its own folder, the user's, then the system's. */
function schemaDirs(uuid) {
    const dirs = [];
    const path = Main.extensionManager.lookup(uuid)?.path;
    if (path)
        dirs.push(GLib.build_filenamev([path, 'schemas']));
    dirs.push(GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell', 'extensions', uuid, 'schemas']));
    for (const dir of GLib.get_system_data_dirs())
        dirs.push(GLib.build_filenamev([dir, 'gnome-shell', 'extensions', uuid, 'schemas']));
    return dirs;
}

/** The settings `schemaId` of extension `uuid`, or null if none found has all of `keys`. */
export function openSettings(uuid, schemaId, keys) {
    for (const dir of schemaDirs(uuid)) {
        if (!GLib.file_test(GLib.build_filenamev([dir, 'gschemas.compiled']), GLib.FileTest.EXISTS))
            continue;
        try {
            const source = Gio.SettingsSchemaSource.new_from_directory(dir, Gio.SettingsSchemaSource.get_default(), false);
            const schema = source.lookup(schemaId, false);
            if (schema && keys.every(key => schema.has_key(key)))
                return new Gio.Settings({settings_schema: schema});
        } catch (e) {
            console.warn(`Isle: the settings of ${uuid} in ${dir}: ${e.message}`);
        }
    }
    return null;
}
