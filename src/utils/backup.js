// src/utils/backup.js
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function exportJsonBackup(payload, filename = `pacetrack-backup-${new Date().toISOString().slice(0, 10)}.json`) {
  const jsonString = JSON.stringify(payload, null, 2);

  if (Capacitor.isNativePlatform()) {
    const result = await Filesystem.writeFile({
      path: filename,
      data: jsonString,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });

    await Share.share({
      title: 'PaceTrack JSON Backup',
      text: 'Save this backup to Google Drive or Files.',
      url: result.uri,
      dialogTitle: 'Export PaceTrack Backup',
    });
    return { ok: true, mode: 'native', uri: result.uri };
  }

  // Web/Chrome fallback
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { ok: true, mode: 'web' };
}
