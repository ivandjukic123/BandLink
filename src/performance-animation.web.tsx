import { useIsFocused } from '@react-navigation/native';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';

const musicGroup = JSON.stringify(require('../assets/music-group.bandlink.json'));
const musicAtRest = JSON.stringify(require('../assets/music-at-rest.bandlink.json'));
const renderConfig = {
  devicePixelRatio: typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1,
  freezeOnOffscreen: false,
};

export function PerformanceAnimation({ active }: { active: boolean }) {
  const focused = useIsFocused();
  return <div aria-hidden="true" style={{ position: 'absolute', left: '50%', bottom: 0,
    width: '100%', maxWidth: 356, aspectRatio: '1', transform: active ? 'translate(-50%, 17%)' : 'translate(-50%, 13%)', pointerEvents: 'none' }}>
    {focused && <DotLottieReact key={String(active)} data={active ? musicGroup : musicAtRest}
      autoplay loop renderConfig={renderConfig} data-testid="performance-animation" data-state={active ? 'live' : 'idle'}
      style={{ width: '100%', height: '100%', display: 'block' }} />}
  </div>;
}
