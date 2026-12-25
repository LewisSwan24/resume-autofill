// Keeping long answers while they are written. It is a choice of this computer, not of the profile, so it saves itself.
import { useEffect, useState } from 'react';
import { useT } from '../../src/i18n';
import { setTypedDraftsOn, typedDraftsOn } from '../../src/storage';
import { Switch } from './ui/controls';

export function TypedDraftsSwitch() {
  const t = useT();
  const [on, setOn] = useState(false);
  useEffect(() => {
    void typedDraftsOn().then(setOn, () => undefined);
  }, []);
  return (
    <Switch
      label={t('drafts.setting')}
      help={t('drafts.settingHelp')}
      checked={on}
      onChange={(next) => {
        setOn(next);
        void setTypedDraftsOn(next).catch(() => setOn(!next));
      }}
    />
  );
}
