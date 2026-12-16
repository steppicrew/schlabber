// Schlabber – the app's root: one view at a time, plus the bottom sheet and the toast.
// All user text is rendered by React (escaped); dangerouslySetInnerHTML is used only for our own
// SVG (data.ts) and catalogue texts with markup whose vars are escaped (th in lib/format.ts).
import type { JSX } from 'react';
import * as st from './store.ts';
import { useUi } from './ui.ts';
import { SheetHost, ToastHost } from './components/Overlay.tsx';
import { Tour } from './components/Tour.tsx';
import { Report } from './components/Report.tsx';
import { Home } from './views/Home.tsx';
import { History } from './views/History.tsx';
import { Drinks } from './views/Drinks.tsx';
import { Animals } from './views/Animals.tsx';
import { Settings } from './views/Settings.tsx';
import { Onboard } from './views/Onboard.tsx';

const VIEWS = { home: Home, history: History, drinks: Drinks, animals: Animals, settings: Settings };

export function App(): JSX.Element {
  const view = useUi((s) => s.view);
  // Re-render everything on a data change: texts follow the language, numbers the data.
  st.useData((s) => s.rev);
  const hasProfile = st.useData((s) => !!s.data.profile);
  const View = hasProfile ? VIEWS[view] : Onboard;
  return (
    <>
      <View key={hasProfile ? view : 'onboard'} />
      {hasProfile && view === 'home' && <Tour />}
      <SheetHost />
      <ToastHost />
      <Report />
    </>
  );
}
