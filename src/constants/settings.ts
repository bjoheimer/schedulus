import type {
  AppSettings,
  CreditUnitId,
  DateFormatId,
  DayOfWeek,
  PdfPaperSizeId,
  ThemePreference,
  TimeFormatId,
  WeekStartId,
} from '../types/schedule';

export const DEFAULT_SETTINGS: AppSettings = {
  dateFormat: 'eu',
  timeFormat: '24h',
  weekStartsOn: 'monday',
  creditUnit: 'ECTS',
  pdfPaperSize: 'a4',
  theme: 'light',
  prepThresholds: {
    tightMaxDays: 2,
    comfortableMinDays: 6,
  },
};

const VALID_DATE_FORMATS = new Set<DateFormatId>(['eu', 'us', 'iso']);
const VALID_TIME_FORMATS = new Set<TimeFormatId>(['24h', '12h']);
const VALID_WEEK_STARTS = new Set<WeekStartId>(['monday', 'sunday']);
const VALID_CREDIT_UNITS = new Set<CreditUnitId>(['ECTS', 'Credits', 'CP', 'LP']);
const VALID_PAPER_SIZES = new Set<PdfPaperSizeId>(['a4', 'letter']);
const VALID_THEMES = new Set<ThemePreference>(['light', 'dark', 'system']);

export function normalizeSettings(
  raw?: Partial<AppSettings> | null,
  legacyTheme?: string | null
): AppSettings {
  const tightRaw = raw?.prepThresholds?.tightMaxDays;
  const tightMaxDays =
    typeof tightRaw === 'number' && Number.isFinite(tightRaw)
      ? Math.min(30, Math.max(0, Math.round(tightRaw)))
      : DEFAULT_SETTINGS.prepThresholds.tightMaxDays;

  const compRaw = raw?.prepThresholds?.comfortableMinDays;
  const comfortableMinDays =
    typeof compRaw === 'number' && Number.isFinite(compRaw)
      ? Math.min(60, Math.max(tightMaxDays + 1, Math.round(compRaw)))
      : Math.max(tightMaxDays + 1, DEFAULT_SETTINGS.prepThresholds.comfortableMinDays);

  const fallbackTheme: ThemePreference =
    legacyTheme === 'dark' ? 'dark' : DEFAULT_SETTINGS.theme;

  return {
    dateFormat:
      raw?.dateFormat && VALID_DATE_FORMATS.has(raw.dateFormat)
        ? raw.dateFormat
        : DEFAULT_SETTINGS.dateFormat,
    timeFormat:
      raw?.timeFormat && VALID_TIME_FORMATS.has(raw.timeFormat)
        ? raw.timeFormat
        : DEFAULT_SETTINGS.timeFormat,
    weekStartsOn:
      raw?.weekStartsOn && VALID_WEEK_STARTS.has(raw.weekStartsOn)
        ? raw.weekStartsOn
        : DEFAULT_SETTINGS.weekStartsOn,
    creditUnit:
      raw?.creditUnit && VALID_CREDIT_UNITS.has(raw.creditUnit)
        ? raw.creditUnit
        : DEFAULT_SETTINGS.creditUnit,
    pdfPaperSize:
      raw?.pdfPaperSize && VALID_PAPER_SIZES.has(raw.pdfPaperSize)
        ? raw.pdfPaperSize
        : DEFAULT_SETTINGS.pdfPaperSize,
    theme:
      raw?.theme && VALID_THEMES.has(raw.theme) ? raw.theme : fallbackTheme,
    prepThresholds: {
      tightMaxDays,
      comfortableMinDays,
    },
  };
}

export function formatCreditBadge(credits: number, unit: CreditUnitId): string {
  if (unit === 'Credits') return `${credits} cr`;
  return `${credits} ${unit}`;
}

export function orderDaysForWeekStart(
  days: DayOfWeek[],
  weekStartsOn: WeekStartId
): DayOfWeek[] {
  if (weekStartsOn === 'sunday') {
    const rank = (d: DayOfWeek) => (d === 6 ? -1 : d);
    return [...days].sort((a, b) => rank(a) - rank(b));
  }
  return [...days].sort((a, b) => a - b);
}
