import { isReachable } from '../tracker/reach';
import { mayRemember } from './askKey';

/** Length of a long answer worth keeping as it is written, and the most of it that is. For the page's script too. */
export const TYPED_DRAFT_MIN = 20;
export const TYPED_DRAFT_MAX = 8000;

/** An address in a long box is no long answer, and stays out like a phone number. */
export const mayKeepDraft = (label: string): boolean => mayRemember(label) && !isReachable({ label });
