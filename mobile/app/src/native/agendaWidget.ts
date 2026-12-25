// Contract of the native AgendaWidget plugin (AgendaWidgetPlugin.java): the home-screen widget with the next dates.
// Its words are rendered here; native code seals them, and keeps them only while a widget is on the home screen.
import { registerPlugin } from '@capacitor/core';

export interface WidgetItem {
  recordId: string;
  /** YYYY-MM-DD; native code says today and tomorrow by itself. */
  date: string;
  day: string;
  time: string;
  text: string;
}

export interface WidgetPayload {
  v: 1;
  heading: string;
  none: string;
  today: string;
  tomorrow: string;
  items: WidgetItem[];
}

export interface AgendaWidgetPlugin {
  status(): Promise<{ placed: boolean; canPin: boolean }>;
  /** Ask the launcher to put it on the home screen; the launcher asks the person. */
  pin(): Promise<{ asked: boolean }>;
  sync(o: WidgetPayload): Promise<{ placed: boolean }>;
}

/** Limits the native side checks. */
export const WIDGET_MAX_ITEMS = 40;
export const WIDGET_MAX_TEXT = 200;

export const createNativeAgendaWidget = (): AgendaWidgetPlugin => registerPlugin<AgendaWidgetPlugin>('AgendaWidget');
