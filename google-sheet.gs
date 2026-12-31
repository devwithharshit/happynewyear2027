/* Ye file site ka hissa nahi hai.
   Ise Google Sheet ke Extensions > Apps Script mein paste karna hai. */

const HEADINGS = ["Time (IST)", "Naam", "Kitna pareshan kiya", "2027 mein kya karna hai", "Visit id"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADINGS);
      sheet.setFrozenRows(1);
    }
    const id = safe(data.id);
    const answers = Array.isArray(data.answers) ? data.answers : [];

    // Ek visit ki ek hi row: pehle naam aata hai, jawab baad mein usi row mein
    const rows = sheet.getLastRow();
    const ids = rows > 1 ? sheet.getRange(2, 5, rows - 1, 1).getValues().map((r) => String(r[0])) : [];
    const found = ids.indexOf(id);
    if (found >= 0) {
      if (answers.length) sheet.getRange(found + 2, 3, 1, 2).setValues([[safe(answers[0]), safe(answers[1])]]);
    } else {
      const time = Utilities.formatDate(new Date(), "Asia/Kolkata", "dd MMM yyyy, hh:mm:ss a");
      sheet.appendRow([time, safe(data.name), safe(answers[0]), safe(answers[1]), id]);
    }
    return ContentService.createTextOutput("ok");
  } finally {
    lock.releaseLock();
  }
}

// Browser mein URL kholne par ye dikhe to setup sahi hai
function doGet() {
  return ContentService.createTextOutput("Sab set hai. Entries aane ke liye taiyaar.");
}

// Koi naam ki jagah =FORMULA likh de to wo chale nahi, sirf text rahe
function safe(v) {
  const s = String(v === undefined || v === null ? "" : v).slice(0, 80);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
