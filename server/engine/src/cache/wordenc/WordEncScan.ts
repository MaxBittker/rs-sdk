import WordEnc from '#/cache/wordenc/WordEnc.js';

export const NOT_LOWERCASE = 1;
export const NUMERICAL = 2;
export const SYMBOL = 4;

/**
 * What the word, domain and TLD scans need to know about a message, worked out once per message
 * instead of once per character comparison. The scan is quadratic in the message length for
 * each of ~1100 words, so a wall of one letter used to cost hundreds of milliseconds.
 */
export default class WordEncScan {
    readonly flags: Uint8Array;
    // by word char code: how many characters at each position spell that letter, and the last position that does
    private readonly lengths: Map<number, { at: Uint8Array; last: number }> = new Map();

    constructor(
        readonly chars: string[],
        private readonly charLen: (nextChar: string, wordChar: string, currentChar: string) => number
    ) {
        this.flags = new Uint8Array(chars.length);
        this.refresh(0, chars.length);
    }

    letter(code: number): { at: Uint8Array; last: number } {
        let letter = this.lengths.get(code);
        if (!letter) {
            letter = { at: new Uint8Array(this.chars.length), last: -1 };
            this.fill(code, letter, 0, this.chars.length);
            this.lengths.set(code, letter);
        }
        return letter;
    }

    // call after changing chars[start, end)
    refresh(start: number, end: number): void {
        for (let index = start; index < end; index++) {
            const char = this.chars[index];
            this.flags[index] = (WordEnc.isNotLowercaseAlpha(char) ? NOT_LOWERCASE : 0) | (WordEnc.isNumerical(char) ? NUMERICAL : 0) | (WordEnc.isSymbol(char) ? SYMBOL : 0);
        }
        // the character before start sees a different next character
        for (const [code, letter] of this.lengths) {
            this.fill(code, letter, Math.max(0, start - 1), end);
        }
    }

    // The last start position that still has every letter of the word, in order, after it; -1 if there is none.
    lastStart(word: Uint16Array): number {
        for (let index = 0; index < word.length; index++) {
            if (this.letter(word[index]).last === -1) {
                return -1;
            }
        }
        let position = this.chars.length;
        for (let index = word.length - 1; index >= 0; index--) {
            const { at, last } = this.letter(word[index]);
            position = Math.min(position - 1, last);
            while (position >= 0 && at[position] === 0) {
                position--;
            }
            if (position < 0) {
                return -1;
            }
        }
        return position;
    }

    // Domains and TLDs: walk the word from startIndex, allowing repeated letters and symbols in between.
    match(startIndex: number, word: Uint16Array): { currentIndex: number; wordIndex: number } {
        const length = this.chars.length;
        let currentIndex = startIndex;
        let wordIndex = 0;
        let current = this.letter(word[0]).at;
        let previous: Uint8Array | null = null;
        while (currentIndex < length) {
            if (current[currentIndex] > 0) {
                currentIndex += current[currentIndex];
                if (++wordIndex >= word.length) {
                    break;
                }
                previous = current;
                current = this.letter(word[wordIndex]).at;
            } else if (previous === null) {
                break;
            } else if (previous[currentIndex] > 0) {
                currentIndex += previous[currentIndex];
            } else if ((this.flags[currentIndex] & SYMBOL) !== 0) {
                currentIndex++;
            } else {
                break;
            }
        }
        return { currentIndex, wordIndex };
    }

    private fill(code: number, letter: { at: Uint8Array; last: number }, start: number, end: number): void {
        const wordChar = String.fromCharCode(code);
        for (let index = start; index < end; index++) {
            const nextChar = index + 1 < this.chars.length ? this.chars[index + 1] : '\u0000';
            letter.at[index] = this.charLen(nextChar, wordChar, this.chars[index]);
        }
        letter.last = this.chars.length - 1;
        while (letter.last >= 0 && letter.at[letter.last] === 0) {
            letter.last--;
        }
    }
}
