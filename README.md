# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/Laurent1031/iban-validator-01/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/Laurent1031/iban-validator-01/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Entry for the make.fun bounty "Fastest Bulk IBAN Checksum Validator in
Node". `main.ts` (plain JavaScript, run by Node.js 22) reads the single
`/input/<id>.in` file and writes one `CC VALID` / `CC INVALID` answer
per input line to `/output/<id>.out`. For local runs the directories
can be overridden with the `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`
environment variables.

## How it works

One pass over the input bytes, no regular expressions, no `BigInt`, no
per-line string work:

- A 256-entry table classifies each byte as a digit (value 0-9), a
  letter (value 10-35, either case), a space (skipped), LF (end of
  line), or anything else (punctuation and non-ASCII bytes, which are
  never valid and never count as leading letters).
- The IBAN checksum moves the first four characters to the end. The
  body (from the fifth character on) is accumulated into a running
  mod-97 value as it streams past, reduced whenever it passes 10^7.
  The head — two letters and two check digits, six decimal digits
  once expanded — is kept aside; since 10^6 mod 97 = 27, the line
  passes the checksum exactly when `(bodyMod * 27 + head) % 97 === 1`.
- Length (15-34) and pattern (`^[A-Z]{2}\d{2}[A-Z0-9]+$` after spaces
  are removed and letters upper-cased) are enforced by the same state
  machine. The moment a line is known invalid — a non-letter in the
  first two positions, a letter among the check digits, a bad byte,
  or a 35th character — its answer is written and the rest of the
  line is skipped with `Buffer.indexOf`.
- Answers are written as bytes into a preallocated buffer, so the
  whole run is a single read, a single scan, and a single write.

## License

MIT. See [LICENSE](LICENSE).
