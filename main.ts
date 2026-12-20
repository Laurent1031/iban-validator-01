'use strict';
// Fastest Bulk IBAN Checksum Validator (Node.js 22, plain JS in main.ts).
//
// Each line is handled in two phases over the raw input bytes. A
// 256-entry table classifies every byte:
//   0..9   digit, value is the digit
//   10..35 letter A-Z / a-z, value is the IBAN number for the letter
//   36     space (skipped wherever it appears)
//   37     LF, end of line
//   38     anything else (punctuation, bytes >= 0x80, ...): never valid
//
// Phase one reads the four head characters (two letters, then two
// check digits), skipping spaces. Any failure there settles the line
// at once: fewer than two leading letters answers XX INVALID, a bad
// check digit answers CC INVALID, and the rest of the line is skipped
// with Buffer.indexOf instead of being walked byte by byte.
//
// Phase two is a tight body loop. The checksum moves the head to the
// end of the number, so the body is accumulated on its own and the
// head (six decimal digits once expanded) is combined at the end:
// the full number is body * 10^6 + head and 10^6 mod 97 = 27, hence
// valid exactly when (bodyMod * 27 + head) % 97 === 1, given the
// length and pattern hold. Instead of multiply-and-reduce per
// character, TRANS[mod * 36 + v] holds the next remainder (times 36,
// so the running value is already the next row offset): one table
// load per body character, no digit/letter branch, no reduction
// branch. A 31st body character makes the line too long whatever
// follows, so it is answered and skipped the same way.

const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The input directory holds exactly one file.
const inName = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + '/' + inName);
const n = buf.length;

const T = new Uint8Array(256).fill(38);
for (let d = 0; d < 10; d++) T[48 + d] = d;
for (let c = 0; c < 26; c++) {
  T[65 + c] = 10 + c;
  T[97 + c] = 10 + c;
}
T[32] = 36;
T[10] = 37;

// TRANS[mod * 36 + v] = nextMod * 36, where a digit advances the
// number by one decimal place and a letter by two.
const TRANS = new Uint16Array(97 * 36);
for (let m = 0; m < 97; m++) {
  for (let v = 0; v < 36; v++) {
    TRANS[m * 36 + v] = ((v < 10 ? m * 10 + v : m * 100 + v) % 97) * 36;
  }
}

// Answers are 9 bytes ("CC VALID\n") or 11 bytes ("CC INVALID\n").
// The first allocation covers the expected line counts outright, so
// short-line inputs never pay for growth copies; the grow path below
// keeps larger inputs correct.
let cap = n > 2097152 ? n : 2097152;
let out = Buffer.allocUnsafe(cap);
let o = 0;
let i = 0;

while (i < n) {
  let c0 = 88; // 'X'
  let c1 = 88; // 'X'
  let valid = false;
  let head = 0;
  let v;

  // Head character 0: must be a letter.
  do { v = T[buf[i++]]; } while (v === 36);
  if (v >= 10 && v < 36) {
    c0 = 55 + v;
    head = v;
    // Head character 1: must be a letter.
    do { v = T[buf[i++]]; } while (v === 36);
    if (v >= 10 && v < 36) {
      c1 = 55 + v;
      head = head * 100 + v;
      // Head character 2: must be a check digit.
      do { v = T[buf[i++]]; } while (v === 36);
      if (v < 10) {
        head = head * 10 + v;
        // Head character 3: must be a check digit.
        do { v = T[buf[i++]]; } while (v === 36);
        if (v < 10) {
          head = head * 10 + v;
          // Body: 11..30 more characters for a total length of
          // 15..34. base is bodyMod * 36 throughout.
          let base = 0;
          let cnt = 0;
          for (;;) {
            v = T[buf[i++]];
            if (v < 36) {
              base = TRANS[base + v];
              if (++cnt > 30) {
                const nl = buf.indexOf(10, i);
                i = nl === -1 ? n : nl + 1;
                break;
              }
            } else if (v === 36) {
              continue;
            } else if (v === 37 || i > n) {
              // LF, or the input ended without one: judge the line.
              valid = cnt >= 11 && ((base / 36) * 27 + head) % 97 === 1;
              break;
            } else {
              const nl = buf.indexOf(10, i);
              i = nl === -1 ? n : nl + 1;
              break;
            }
          }
        } else if (v !== 37) {
          const nl = buf.indexOf(10, i);
          i = nl === -1 ? n : nl + 1;
        }
      } else if (v !== 37) {
        const nl = buf.indexOf(10, i);
        i = nl === -1 ? n : nl + 1;
      }
    } else {
      // One leading letter only: the answer is XX, not the letter.
      c0 = 88;
      if (v !== 37) {
        const nl = buf.indexOf(10, i);
        i = nl === -1 ? n : nl + 1;
      }
    }
  } else if (v !== 37) {
    const nl = buf.indexOf(10, i);
    i = nl === -1 ? n : nl + 1;
  }

  if (o + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    out.copy(bigger, 0, 0, o);
    out = bigger;
    cap *= 2;
  }
  out[o] = c0;
  out[o + 1] = c1;
  out[o + 2] = 32;
  if (valid) {
    out[o + 3] = 86; // V
    out[o + 4] = 65; // A
    out[o + 5] = 76; // L
    out[o + 6] = 73; // I
    out[o + 7] = 68; // D
    out[o + 8] = 10;
    o += 9;
  } else {
    out[o + 3] = 73; // I
    out[o + 4] = 78; // N
    out[o + 5] = 86; // V
    out[o + 6] = 65; // A
    out[o + 7] = 76; // L
    out[o + 8] = 73; // I
    out[o + 9] = 68; // D
    out[o + 10] = 10;
    o += 11;
  }
}

fs.writeFileSync(outDir + '/' + inName.slice(0, -3) + '.out',
                 out.subarray(0, o));
