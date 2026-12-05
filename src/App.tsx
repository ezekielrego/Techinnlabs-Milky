/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import LiquidMilkTypography from './components/LiquidMilkTypography';

export default function App() {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const reducedMotionOverride =
    params?.get('reducedMotion') === '1' ? true : undefined;
  const customBg = params?.get('bg');
  const stageBg =
    customBg && /^#[0-9a-fA-F]{3,8}$/.test(customBg) ? customBg : '#000000';

  return (
    <main
      className="min-h-[100dvh] w-full flex items-center justify-center p-2 sm:p-4 overflow-x-hidden"
      style={{ backgroundColor: stageBg }}
    >
      <div className="w-full max-w-[min(1280px,calc((100dvh-2rem)*1.5))] aspect-[3/2]">
        <LiquidMilkTypography reducedMotion={reducedMotionOverride} />
      </div>
    </main>
  );
}
