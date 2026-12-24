import type { ReactNode } from 'react';
import type { SceneComponentProps, SceneId } from '../types';
import { HospitalScene } from './scenes/HospitalScene';
import { PaymentScene } from './scenes/PaymentScene';
import { PopupScene } from './scenes/PopupScene';
import { ScreenshotScene } from './scenes/ScreenshotScene';

interface MockAppScreensProps extends SceneComponentProps {
  sceneId: SceneId;
  screenshotUrl: string | null;
  /** 真实屏幕画面专用：画在图片真实内容矩形里的浮层（标注 / 反诈红框） */
  overlay?: ReactNode;
}

/** 父母端内置的真实高频场景界面：按当前场景渲染对应界面，子女端镜像渲染的是同一个组件 */
export function MockAppScreens({ sceneId, screenshotUrl, overlay, ...sceneProps }: MockAppScreensProps) {
  switch (sceneId) {
    case 'hospital':
      return <HospitalScene {...sceneProps} />;
    case 'popup':
      return <PopupScene {...sceneProps} />;
    case 'payment':
      return <PaymentScene {...sceneProps} />;
    case 'screenshot':
      return <ScreenshotScene url={screenshotUrl} overlay={overlay} />;
  }
}
