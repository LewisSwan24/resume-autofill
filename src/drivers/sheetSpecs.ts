// Phone forms built with Vant or Ant Design Mobile: a row says 请选择, and a tap brings a sheet up from the bottom with
// wheels, a list, a chain of places or a calendar. Class names are from the libraries' published source. Not tried on a
// real recruitment site.

export interface SheetSpec {
  /** The row on the page. */
  root: string;
  disabled: string;
  label: string;
  /** Inside the row: what it shows, as an input's value or as text. */
  valueInput?: string;
  value?: string;
  /** The sheet, anywhere on the page. */
  sheet: string;
  column: string;
  item: string;
  /** On an item of a wheel: it is the one in the middle. */
  picked: string;
  confirm: string;
  cancel: string;
  /** A chain of places: the tabs' panel, a row in it, and what marks the row taken. */
  chain: string;
  chainItem: string;
  /** A plain list of actions or answers. */
  listItem: string;
  /** Rows with a box to tick, for several answers. */
  tick: string;
  ticked: string;
  calendar?: { month: string; title: string; day: string; confirm: string };
}

const TAKES_A_TAP = 'input.van-field__control[readonly]';

export const SHEETS = {
  vant: {
    root: `.van-field.van-cell--clickable:has(${TAKES_A_TAP}), .van-field:has(${TAKES_A_TAP}[placeholder*="选择"]), .van-field:has(${TAKES_A_TAP}[placeholder*="elect"])`,
    disabled: '.van-field--disabled',
    label: '.van-field__label',
    valueInput: 'input.van-field__control',
    sheet: '.van-popup',
    column: '.van-picker-column',
    item: '.van-picker-column__item',
    picked: '.van-picker-column__item--selected',
    confirm: '.van-picker__confirm',
    cancel: '.van-picker__cancel, .van-cascader__close-icon, .van-action-sheet__cancel, .van-action-sheet__close, .van-popup__close-icon',
    chain: '.van-cascader__options',
    chainItem: '.van-cascader__option',
    listItem: '.van-action-sheet__item, .van-radio, .van-cell--clickable',
    tick: '.van-checkbox',
    ticked: '.van-checkbox__icon--checked',
    calendar: { month: '.van-calendar__month', title: '.van-calendar__month-title', day: '.van-calendar__day', confirm: '.van-calendar__confirm' },
  },
  antdMobile: {
    // Only a row with an arrow opens anything, and one with a box in it is typed into.
    root: '.adm-form-item:has(.adm-list-item-content-arrow):not(:has(input, textarea))',
    disabled: '.adm-list-item-disabled',
    label: '.adm-form-item-label',
    value: '.adm-form-item-child-inner',
    sheet: '.adm-popup-body',
    column: '.adm-picker-view-column',
    item: '.adm-picker-view-column-item',
    picked: '.adm-picker-view-column-item-active',
    confirm: '.adm-picker-header-button:last-child',
    cancel: '.adm-picker-header-button:first-child, .adm-cascader-header-button:first-child, .adm-popup-close-icon',
    chain: '.adm-cascader-view-content',
    chainItem: '.adm-check-list-item, .adm-cascader-view-item',
    listItem: '.adm-action-sheet-button-item, .adm-check-list-item, .adm-radio, .adm-selector-item',
    tick: '.adm-checkbox',
    ticked: '.adm-checkbox-checked',
  },
} as const satisfies Record<string, SheetSpec>;

const ALL = Object.values(SHEETS) as SheetSpec[];
export const SHEET_ROOT = ALL.map((s) => s.root).join(', ');

export const sheetOf = (root: Element): SheetSpec | null => ALL.find((s) => root.matches(s.root)) ?? null;

const squash = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

/** The row's own words: its label and what an empty row says. */
function askedIn(root: Element): string {
  const spec = sheetOf(root);
  if (!spec) return '';
  const input = spec.valueInput ? root.querySelector<HTMLInputElement>(spec.valueInput) : null;
  return `${squash(root.querySelector(spec.label)?.textContent)} ${squash(input?.placeholder)}`;
}

const A_DATE = /日期|年月|生日|出生(?!地)|时间(?!段)|\bdate\b|\bbirth(?!place)|\bmonth\b|\byear of\b/i;
const NO_DATE = /工作时间|到岗时间|到岗周期|面试时间|时间安排|时间要求/;
const A_PLACE = /地区|省市|省份|城市|所在地|籍贯|户口|户籍|生源地|出生地|居住地|现居|区域|\b(?:city|province|region|location)\b/i;

export const asksSheetDate = (root: Element): boolean => A_DATE.test(askedIn(root)) && !NO_DATE.test(askedIn(root));
export const asksSheetPlace = (root: Element): boolean => !asksSheetDate(root) && A_PLACE.test(askedIn(root));
