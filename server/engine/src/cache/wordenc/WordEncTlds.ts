import WordEnc from '#/cache/wordenc/WordEnc.js';
import WordEncBadWords from '#/cache/wordenc/WordEncBadWords.js';
import WordEncDomains from '#/cache/wordenc/WordEncDomains.js';
import WordEncScan from '#/cache/wordenc/WordEncScan.js';

export default class WordEncTlds {
    private readonly wordEncBadWords: WordEncBadWords;
    private readonly wordEncDomains: WordEncDomains;

    readonly tlds: Uint16Array[] = [];
    readonly tldTypes: number[] = [];

    constructor(wordEncBadWords: WordEncBadWords, wordEncDomains: WordEncDomains) {
        this.wordEncBadWords = wordEncBadWords;
        this.wordEncDomains = wordEncDomains;
    }

    filter(chars: string[]): void {
        const period = [...chars];
        const slash = [...chars];
        this.wordEncBadWords.filterBadCombinations(null, period, WordEnc.PERIOD);
        this.wordEncBadWords.filterBadCombinations(null, slash, WordEnc.SLASH);
        const scan = new WordEncScan(chars, this.wordEncDomains.getEmulatedDomainCharLen);
        for (let index = 0; index < this.tlds.length; index++) {
            this.filterTld(slash, this.tldTypes[index], chars, this.tlds[index], period, scan);
        }
    }

    private filterTld(slash: string[], tldType: number, chars: string[], tld: Uint16Array, period: string[], scan: WordEncScan): void {
        if (tld.length > chars.length) {
            return;
        }
        let lastStart = Math.min(scan.lastStart(tld), chars.length - tld.length);
        for (let index = 0; index <= lastStart; index++) {
            const { currentIndex, wordIndex: tldIndex } = scan.match(index, tld);
            if (tldIndex < tld.length) {
                continue;
            }
            let shouldFilter = false;
            const periodFilterStatus = WordEnc.prefixSymbolStatus(index, chars, 3, period, [',', '.']);
            const slashFilterStatus = WordEnc.suffixSymbolStatus(currentIndex - 1, chars, 5, slash, ['\\', '/']);
            if (tldType == 1 && periodFilterStatus > 0 && slashFilterStatus > 0) {
                shouldFilter = true;
            }
            if (tldType == 2 && ((periodFilterStatus > 2 && slashFilterStatus > 0) || (periodFilterStatus > 0 && slashFilterStatus > 2))) {
                shouldFilter = true;
            }
            if (tldType == 3 && periodFilterStatus > 0 && slashFilterStatus > 2) {
                shouldFilter = true;
            }
            if (!shouldFilter) {
                continue;
            }
            let startFilterIndex = index;
            let endFilterIndex = currentIndex - 1;
            let foundPeriod = false;
            let periodIndex;
            if (periodFilterStatus > 2) {
                if (periodFilterStatus == 4) {
                    foundPeriod = false;
                    for (periodIndex = index - 1; periodIndex >= 0; periodIndex--) {
                        if (foundPeriod) {
                            if (period[periodIndex] != '*') {
                                break;
                            }
                            startFilterIndex = periodIndex;
                        } else if (period[periodIndex] == '*') {
                            startFilterIndex = periodIndex;
                            foundPeriod = true;
                        }
                    }
                }
                foundPeriod = false;
                for (periodIndex = startFilterIndex - 1; periodIndex >= 0; periodIndex--) {
                    if (foundPeriod) {
                        if (WordEnc.isSymbol(chars[periodIndex])) {
                            break;
                        }
                        startFilterIndex = periodIndex;
                    } else if (!WordEnc.isSymbol(chars[periodIndex])) {
                        foundPeriod = true;
                        startFilterIndex = periodIndex;
                    }
                }
            }
            if (slashFilterStatus > 2) {
                if (slashFilterStatus == 4) {
                    foundPeriod = false;
                    for (periodIndex = endFilterIndex + 1; periodIndex < chars.length; periodIndex++) {
                        if (foundPeriod) {
                            if (slash[periodIndex] != '*') {
                                break;
                            }
                            endFilterIndex = periodIndex;
                        } else if (slash[periodIndex] == '*') {
                            endFilterIndex = periodIndex;
                            foundPeriod = true;
                        }
                    }
                }
                foundPeriod = false;
                for (periodIndex = endFilterIndex + 1; periodIndex < chars.length; periodIndex++) {
                    if (foundPeriod) {
                        if (WordEnc.isSymbol(chars[periodIndex])) {
                            break;
                        }
                        endFilterIndex = periodIndex;
                    } else if (!WordEnc.isSymbol(chars[periodIndex])) {
                        foundPeriod = true;
                        endFilterIndex = periodIndex;
                    }
                }
            }
            WordEnc.maskChars(startFilterIndex, endFilterIndex + 1, chars);
            scan.refresh(startFilterIndex, endFilterIndex + 1);
            lastStart = Math.min(scan.lastStart(tld), chars.length - tld.length);
        }
    }
}
