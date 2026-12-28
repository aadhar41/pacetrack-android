// src/utils/googleDriveBackup.js
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

export async function uploadBackupToDrive(accessToken, payload) {
  const metadata = {
    name: `pacetrack-backup-${new Date().toISOString().slice(0, 10)}.json`,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));

  const res = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Drive upload failed (${res.status})`);
  }
  return res.json();
}
