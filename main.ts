'use strict';
// Fastest Bulk IBAN Checksum Validator (Node.js 22, plain JS in main.ts).
//
// One pass over the input bytes. A 256-entry table classifies each byte:
//   0..9   digit, value is the digit
//   10..35 letter A-Z / a-z, value is the IBAN number for the letter
//   -1     space (skipped wherever it appears)
//   -2     LF, end of line
//   -3     anything else (punctuation, bytes >= 0x80, ...): never valid
//
// The checksum moves the first four characters to the end. Instead of
// rearranging, the body (characters from position 4 on) is accumulated
// into a running mod-97 value as it streams past, while the head
// (two letters + two check digits = six decimal digits once expanded)
// is kept aside. The full number is body * 10^6 + head, and
// 10^6 mod 97 = 27, so a line is valid exactly when
// (bodyMod * 27 + head) % 97 === 1, given the length and pattern hold.
//
// As soon as a line is known to be invalid (a non-letter among the
// first two characters, a letter among the check digits, a bad byte,
// or a 35th character), its answer is written and the rest of the line
// is skipped with Buffer.indexOf instead of being walked byte by byte.

const fs = require('fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const inName = fs.readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = fs.readFileSync(inDir + '/' + inName);
const n = buf.length;

const T = new Int8Array(256).fill(-3);
for (let d = 0; d < 10; d++) T[48 + d] = d;
for (let c = 0; c < 26; c++) {
  T[65 + c] = 10 + c;
  T[97 + c] = 10 + c;
}
T[32] = -1;
T[10] = -2;

// Output is 9 bytes ("CC VALID\n") or 11 bytes ("CC INVALID\n") per
// line. Typical lines are far longer than that, so the input size is
// a safe first allocation; emit() grows it if short lines overflow.
let cap = n > 65536 ? n : 65536;
let out = Buffer.allocUnsafe(cap);
let o = 0;

function emit(c0, c1, valid) {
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

// Per-line state, reset after every answer.
let pos = 0; // non-space characters seen on this line
let c0 = 88; // 'X'
let c1 = 88; // 'X'
let head = 0; // first four characters expanded to decimal digits
let mod = 0; // body value mod 97 so far

let i = 0;
while (i < n) {
  const v = T[buf[i++]];
  if (v >= 0) {
    if (pos >= 4) {
      mod = v < 10 ? mod * 10 + v : mod * 100 + v;
      if (mod > 10000000) mod %= 97;
      pos++;
      if (pos > 34) {
        // 35th character: too long whatever follows.
        emit(c0, c1, false);
        const nl = buf.indexOf(10, i);
        i = nl === -1 ? n : nl + 1;
        pos = 0; c0 = 88; c1 = 88; head = 0; mod = 0;
      }
    } else if (pos < 2) {
      if (v < 10) {
        // Digit where a leading letter must be.
        emit(88, 88, false);
        const nl = buf.indexOf(10, i);
        i = nl === -1 ? n : nl + 1;
        pos = 0; c0 = 88; c1 = 88; head = 0; mod = 0;
      } else {
        if (pos === 0) c0 = 55 + v; else c1 = 55 + v;
        head = head * 100 + v;
        pos++;
      }
    } else {
      // Positions 2 and 3: check digits, digits only.
      if (v >= 10) {
        emit(c0, c1, false);
        const nl = buf.indexOf(10, i);
        i = nl === -1 ? n : nl + 1;
        pos = 0; c0 = 88; c1 = 88; head = 0; mod = 0;
      } else {
        head = head * 10 + v;
        pos++;
      }
    }
  } else if (v === -2) {
    // End of line. Length 15..34 and pattern already enforced by the
    // state machine; only the checksum and the short cases remain.
    // pos < 2 (empty / spaces-only / one letter) has c1 still 'X' but
    // must answer XX, and pos 2..14 is too short.
    if (pos >= 15) {
      emit(c0, c1, (mod * 27 + head) % 97 === 1);
    } else if (pos >= 2) {
      emit(c0, c1, false);
    } else {
      emit(88, 88, false);
    }
    pos = 0; c0 = 88; c1 = 88; head = 0; mod = 0;
  } else if (v === -3) {
    // Punctuation or a non-ASCII byte: invalid wherever it sits.
    if (pos >= 2) emit(c0, c1, false); else emit(88, 88, false);
    const nl = buf.indexOf(10, i);
    i = nl === -1 ? n : nl + 1;
    pos = 0; c0 = 88; c1 = 88; head = 0; mod = 0;
  }
  // v === -1: space, skipped.
}

const outName = inName.slice(0, -3) + '.out';
fs.writeFileSync(outDir + '/' + outName, out.subarray(0, o));
