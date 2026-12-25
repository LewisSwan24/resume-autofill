// The component libraries whose lists and date boxes share one shape: a box on the page, a panel that opens apart from
// it, rows inside the panel. Class names are the ones each library documents or publishes in its own source (iView /
// View UI, Arco, Semi, TDesign, Naive UI, layui, Select2, Chosen, bootstrap-select). Not tried on a real recruitment site.

export interface PopupListSpec {
  root: string;
  disabled: string;
  multiple: string;
  /** What opens the panel, inside the root. The root itself when nothing here fits. */
  trigger: string;
  /** Where a search is typed: inside the root or inside the open panel. */
  search?: string;
  /** The open panel, anywhere on the page. */
  panel: string;
  option: string;
  /** Inside an option: its words, when the option holds more than those. */
  optionText?: string;
  /** Inside the root: the answer as text. */
  value?: string;
  /** Inside the root: the input whose value is the answer. */
  valueInput?: string;
  /** Inside the root: each answer of a list that takes several. */
  tags: string;
  /** What scrolls inside the panel, for a list that draws only the rows in sight. */
  scroller?: string;
  /** The hidden <select> behind the box. */
  backing?: 'before' | 'inside';
}

export const POPUP_LISTS = {
  iview: {
    // An auto-complete box wears the class too, and keeps whatever is typed.
    root: '.ivu-select:not(.ivu-auto-complete)',
    disabled: '.ivu-select-disabled',
    multiple: '.ivu-select-multiple',
    trigger: '.ivu-select-selection',
    search: 'input.ivu-select-input',
    panel: '.ivu-select-dropdown',
    option: 'li.ivu-select-item',
    value: '.ivu-select-selected-value',
    valueInput: 'input.ivu-select-input',
    tags: '.ivu-tag-text',
  },
  arco: {
    // React draws the box inside the root; Vue puts both classes on one element.
    root: '.arco-select, .arco-select-view-single, .arco-select-view-multiple',
    disabled: '.arco-select-disabled, .arco-select-view-disabled',
    multiple: '.arco-select-multiple, .arco-select-view-multiple',
    trigger: '.arco-select-view',
    search: 'input.arco-select-view-input, .arco-input-tag-input',
    panel: '.arco-select-popup, .arco-select-dropdown',
    option: '.arco-select-option',
    value: '.arco-select-view-value:not(.arco-select-view-value-hidden)',
    tags: '.arco-tag-content',
    scroller: '.arco-select-popup-inner, .arco-scrollbar-container',
  },
  semi: {
    root: '.semi-select',
    disabled: '.semi-select-disabled',
    multiple: '.semi-select-multiple',
    trigger: '.semi-select-selection',
    search: '.semi-select-input input, .semi-select-dropdown-input input',
    panel: '.semi-select-option-list-wrapper',
    option: '.semi-select-option',
    value: '.semi-select-selection-text:not(.semi-select-selection-placeholder)',
    tags: '.semi-tag-content',
    scroller: '.semi-select-option-list',
  },
  tdesign: {
    root: '.t-select__wrap, .t-select',
    disabled: '.t-is-disabled',
    multiple: '.t-select-input--multiple, .t-tag-input',
    trigger: '.t-input',
    search: 'input.t-input__inner',
    panel: '.t-select__dropdown',
    option: '.t-select-option',
    valueInput: 'input.t-input__inner',
    tags: '.t-tag',
    scroller: '.t-popup__content',
  },
  naive: {
    root: '.n-select',
    disabled: '.n-base-selection--disabled',
    multiple: '.n-base-selection--multiple',
    trigger: '.n-base-selection',
    search: 'input.n-base-selection-input, input.n-base-selection-input-tag__input',
    panel: '.n-base-select-menu',
    option: '.n-base-select-option',
    optionText: '.n-base-select-option__content',
    value: '.n-base-selection-label__render-label, .n-base-selection-input__content',
    tags: '.n-tag__content',
    scroller: '.v-vl',
  },
  layui: {
    root: '.layui-form-select',
    disabled: '.layui-select-disabled',
    multiple: '.layui-form-select-multiple',
    trigger: '.layui-select-title',
    search: '.layui-select-title input',
    panel: '.layui-form-select dl',
    option: 'dd:not(.layui-select-tips)',
    valueInput: '.layui-select-title input',
    tags: '.layui-select-tag',
  },
  select2: {
    // The panel wears the same class as the box, and only the box holds a .selection.
    root: '.select2-container:has(> .selection)',
    disabled: '.select2-container--disabled',
    multiple: '.select2-selection--multiple',
    trigger: '.select2-selection',
    search: '.select2-search__field',
    panel: '.select2-dropdown',
    option: '.select2-results__option[aria-selected], .select2-results__option--selectable',
    value: '.select2-selection__rendered',
    tags: '.select2-selection__choice',
    scroller: '.select2-results__options',
    backing: 'before',
  },
  chosen: {
    root: '.chosen-container',
    disabled: '.chosen-disabled',
    multiple: '.chosen-container-multi',
    trigger: '.chosen-single, .chosen-choices',
    search: '.chosen-search input, .search-field input',
    panel: '.chosen-with-drop .chosen-drop',
    option: 'li.active-result',
    value: '.chosen-single:not(.chosen-default) > span',
    tags: '.search-choice > span',
    scroller: '.chosen-results',
    backing: 'before',
  },
  bootstrapSelect: {
    root: '.bootstrap-select',
    disabled: '.bootstrap-select.disabled',
    multiple: '.bootstrap-select.show-tick',
    trigger: 'button.dropdown-toggle',
    search: '.bs-searchbox input',
    panel: '.bootstrap-select .dropdown-menu',
    option: '.dropdown-menu li:not(.disabled):not(.divider):not(.dropdown-header) > a',
    optionText: '.text',
    value: 'button:not(.bs-placeholder) .filter-option',
    tags: '.no-tags-of-its-own',
    backing: 'inside',
  },
} as const satisfies Record<string, PopupListSpec>;

export type PopupListName = keyof typeof POPUP_LISTS;

const LISTS = Object.values(POPUP_LISTS) as PopupListSpec[];

/** The spec a box belongs to, or null when it is none of these. */
export function popupListOf(root: Element): PopupListSpec | null {
  return LISTS.find((s) => root.matches(s.root)) ?? null;
}

/** The <select> the box stands in for. Chosen, Select2 and bootstrap-select keep it, and the form sends it. */
export function backingSelect(root: Element): HTMLSelectElement | null {
  const spec = popupListOf(root);
  if (!spec?.backing) return null;
  if (spec.backing === 'inside') return root.querySelector<HTMLSelectElement>('select');
  const before = root.previousElementSibling;
  return before?.tagName === 'SELECT' ? (before as HTMLSelectElement) : null;
}

// ---- date boxes that take typing -------------------------------------------------------------------------------------

export interface PopupDateSpec {
  root: string;
  disabled: string;
  input: string;
  range: string;
  panel: string;
}

export const POPUP_DATES = {
  iview: {
    root: '.ivu-date-picker',
    disabled: '.ivu-input-disabled',
    input: 'input.ivu-input',
    range: '.ivu-date-picker-range',
    panel: '.ivu-date-picker .ivu-select-dropdown, .ivu-date-picker-transfer',
  },
  arco: {
    root: '.arco-picker',
    disabled: '.arco-picker-disabled',
    input: '.arco-picker-input input',
    range: '.arco-picker-range',
    panel: '.arco-picker-container',
  },
  semi: {
    root: '.semi-datepicker',
    disabled: '.semi-input-wrapper-disabled',
    input: 'input.semi-input',
    range: '.semi-datepicker-range-input',
    panel: '.semi-datepicker-container',
  },
  tdesign: {
    root: '.t-date-picker, .t-date-range-picker',
    disabled: '.t-is-disabled',
    input: 'input.t-input__inner',
    range: '.t-date-range-picker',
    panel: '.t-date-picker__panel, .t-date-range-picker__panel',
  },
  naive: {
    root: '.n-date-picker',
    disabled: '.n-date-picker--disabled, .n-input--disabled',
    input: 'input.n-input__input-el',
    range: '.n-date-picker--range',
    panel: '.n-date-panel',
  },
} as const satisfies Record<string, PopupDateSpec>;

const DATES = Object.values(POPUP_DATES) as PopupDateSpec[];

export const popupDateOf = (root: Element): PopupDateSpec | null => DATES.find((s) => root.matches(s.root)) ?? null;

/** Two inputs in one date box, or a class that says so. */
export function isPopupDateRange(root: Element): boolean {
  const spec = popupDateOf(root);
  if (!spec) return false;
  return root.matches(spec.range) || root.querySelector(spec.range) !== null || root.querySelectorAll(spec.input).length === 2;
}
