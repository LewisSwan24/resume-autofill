// Registers every library driver. The native driver is the registry's built-in fallback.
import { antdDrivers } from './antd';
import { ariaAnswerButtonsDriver, ariaDriver } from './aria';
import { elementDrivers } from './element';
import { beisenDrivers } from './beisen';
import { feishuDrivers } from './feishu';
import { lyteDrivers } from './lyte';
import { feishuDesktopDrivers } from './feishuDesktop';
import { feishuMobileDrivers } from './feishuMobile';
import { mokaDrivers } from './moka';
import { mokaMobileDrivers } from './mokaMobile';
import { popupDrivers } from './popupList';
import { registerDriver } from './registry';
import { searchBoxDriver } from './searchBox';
import { sheetDriver } from './sheet';
import { workdayPromptDriver } from './workday/prompt';

let registered = false;

export function registerAllDrivers(): void {
  if (registered) return;
  registered = true;
  for (const d of [...antdDrivers, ...elementDrivers, ...mokaDrivers, ...mokaMobileDrivers, ...feishuDrivers, ...feishuMobileDrivers, ...feishuDesktopDrivers, ...beisenDrivers, ...lyteDrivers, ...popupDrivers, sheetDriver, ariaDriver, ariaAnswerButtonsDriver, searchBoxDriver, workdayPromptDriver]) registerDriver(d);
}
