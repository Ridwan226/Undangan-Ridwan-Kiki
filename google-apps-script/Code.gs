const SHEET_RSVP = 'RSVP';
const SHEET_WISHES = 'Wishes';
const SHEET_VISITS = 'Pengunjung';
const TIMEZONE = 'Asia/Jakarta';

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function sanitizeCell_(value, maxLength) {
  let text = String(value == null ? '' : value).trim();
  if (maxLength && text.length > maxLength) {
    text = text.slice(0, maxLength);
  }
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return text;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || '';

    if (action === 'wishes') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = getOrCreateSheet_(ss, SHEET_WISHES, ['created_at', 'Nama', 'Doa & Ucapan']);
      const lastRow = sheet.getLastRow();
      const limit = Math.min(Math.max(parseInt(params.limit || '8', 10) || 8, 1), 50);
      const offset = Math.max(parseInt(params.offset || '0', 10) || 0, 0);

      if (lastRow <= 1) {
        return jsonResponse_({ ok: true, data: [], total: 0 });
      }

      const rows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
      const items = [];
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        const [rawDate, rawName, rawMessage] = rows[i];
        const name = String(rawName || '').trim();
        const message = String(rawMessage || '').trim();
        if (!name && !message) continue;
        const createdAt = rawDate instanceof Date
          ? rawDate.toISOString()
          : String(rawDate || new Date().toISOString());
        items.push({ name, message, created_at: createdAt });
      }

      const sliced = items.slice(offset, offset + limit);
      return jsonResponse_({ ok: true, data: sliced, total: items.length });
    }

    return jsonResponse_({ ok: true, status: 'Wedding RSVP & Wishes API ready' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : 'Server error' });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    const action = String(payload.action || 'rsvp').trim();
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'rsvp') {
      const name = sanitizeCell_(payload.name, 100);
      const attendanceRaw = String(payload.attendance || '').trim();
      if (!name) {
        return jsonResponse_({ ok: false, error: 'Nama wajib diisi.' });
      }
      if (attendanceRaw !== 'attending' && attendanceRaw !== 'not_attending') {
        return jsonResponse_({ ok: false, error: 'Silakan pilih konfirmasi kehadiran.' });
      }

      const attending = attendanceRaw === 'attending';
      const attendanceLabel = attending ? 'Hadir' : 'Belum dapat hadir';
      const parsedCount = parseInt(payload.guestCount, 10);
      const guestCount = attending
        ? Math.min(Math.max(Number.isFinite(parsedCount) ? parsedCount : 1, 1), 5)
        : 0;
      const timestamp = Utilities.formatDate(new Date(), TIMEZONE, 'dd/MM/yyyy HH:mm:ss');

      const sheet = getOrCreateSheet_(ss, SHEET_RSVP, ['Waktu (WIB)', 'Nama', 'Kehadiran', 'Jumlah Tamu']);
      sheet.appendRow([timestamp, name, attendanceLabel, guestCount]);
      return jsonResponse_({ ok: true });
    }

    if (action === 'wish') {
      const name = sanitizeCell_(payload.name, 100);
      const message = sanitizeCell_(payload.message, 500);
      if (!name || !message) {
        return jsonResponse_({ ok: false, error: 'Nama dan ucapan wajib diisi.' });
      }

      const sheet = getOrCreateSheet_(ss, SHEET_WISHES, ['created_at', 'Nama', 'Doa & Ucapan']);
      sheet.appendRow([new Date().toISOString(), name, message]);
      return jsonResponse_({ ok: true });
    }

    if (action === 'visit') {
      const name = sanitizeCell_(payload.name, 100) || 'Tamu Undangan';
      const timestamp = Utilities.formatDate(new Date(), TIMEZONE, 'dd/MM/yyyy HH:mm:ss');
      const sheet = getOrCreateSheet_(ss, SHEET_VISITS, ['No', 'Nama', 'Tanggal Akses (WIB)']);
      const nextNo = Math.max(sheet.getLastRow(), 1);
      sheet.appendRow([nextNo, name, timestamp]);
      return jsonResponse_({ ok: true });
    }

    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenali.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : 'Gagal menyimpan data.' });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}
