import WordEnc from '#/cache/wordenc/WordEnc.js';
import WordEncBadWords from '#/cache/wordenc/WordEncBadWords.js';
import WordEncScan from '#/cache/wordenc/WordEncScan.js';

export default class WordEncDomains {
    private readonly wordEncBadWords: WordEncBadWords;

    readonly domains: Uint16Array[] = [];

    constructor(wordEncBadWords: WordEncBadWords) {
        this.wordEncBadWords = wordEncBadWords;
    }

    filter(chars: string[]): void {
        const ampersat = [...chars];
        const period = [...chars];
        this.wordEncBadWords.filterBadCombinations(null, ampersat, WordEnc.AMPERSAT);
        this.wordEncBadWords.filterBadCombinations(null, period, WordEnc.PERIOD);
        const scan = new WordEncScan(chars, this.getEmulatedDomainCharLen);
        for (let index = this.domains.length - 1; index >= 0; index--) {
            this.filterDomain(period, ampersat, this.domains[index], chars, scan);
        }
    }

    getEmulatedDomainCharLen(nextChar: string, domainChar: string, currentChar: string): number {
        if (domainChar == currentChar) {
            return 1;
        } else if (domainChar == 'o' && currentChar == '0') {
            return 1;
        } else if (domainChar == 'o' && currentChar == '(' && nextChar == ')') {
            return 2;
        } else if (domainChar == 'c' && (currentChar == '(' || currentChar == '<' || currentChar == '[')) {
            return 1;
        } else if (domainChar == 'e' && currentChar == '€') {
            return 1;
        } else if (domainChar == 's' && currentChar == '$') {
            return 1;
        } else if (domainChar == 'l' && currentChar == 'i') {
            return 1;
        }
        return 0;
    }

    private filterDomain(period: string[], ampersat: string[], domain: Uint16Array, chars: string[], scan: WordEncScan): void {
        const domainLength = domain.length;
        const charsLength = chars.length;
        let lastStart = Math.min(scan.lastStart(domain), charsLength - domainLength);
        for (let index = 0; index <= lastStart; index++) {
            const { matched, currentIndex } = this.findMatchingDomain(index, domain, scan);
            if (!matched) {
                continue;
            }
            const ampersatStatus = WordEnc.prefixSymbolStatus(index, chars, 3, ampersat, ['@']);
            const periodStatus = WordEnc.suffixSymbolStatus(currentIndex - 1, chars, 3, period, ['.', ',']);
            const shouldFilter = ampersatStatus > 2 || periodStatus > 2;
            if (!shouldFilter) {
                continue;
            }
            WordEnc.maskChars(index, currentIndex, chars);
            scan.refresh(index, currentIndex);
            lastStart = Math.min(scan.lastStart(domain), charsLength - domainLength);
        }
    }

    private findMatchingDomain(startIndex: number, domain: Uint16Array, scan: WordEncScan): { matched: boolean; currentIndex: number } {
        const { wordIndex, currentIndex } = scan.match(startIndex, domain);
        return { matched: wordIndex >= domain.length, currentIndex };
    }
}
