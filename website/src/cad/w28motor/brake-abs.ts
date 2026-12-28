/**
 * KT28: „ABS“ je plast i protiblokovací brzdový systém. V názvu „Snímač ABS“, „Držák snímače ABS“ nebo „Jednotka ABS“ není
 * údajem o materiálu – dřív takový název skončil ✗ drawing.note-title-data a sestava nešla ani založit. „Kryt ABS“ zůstává nálezem.
 */
const NEAR = /sn[ií]ma[čc]|senzor|[čc]idl|jednotk|modul|v[ěe]nec|v[ěe]nc|brzd|sensor|unit|brake|tone ring|brems|steuerger|geber|hydraulik/i;
export const withoutBrakeAbs = (t: string): string => (/\bABS\b/.test(t) && NEAR.test(t) ? t.replace(/\bABS\b/g, " ") : t);
