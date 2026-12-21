import type { SceneId, ScenarioMeta, SceneState } from '../types';

export const SCENARIOS: ScenarioMeta[] = [
  { id: 'hospital', tag: '场景 A', title: '医院挂号缴费', hint: '干扰按钮太多，找不到「去缴费」' },
  { id: 'popup', tag: '场景 B', title: '疑似诱导弹窗', hint: '「恭喜领补贴」弹窗，关闭叉号很小' },
  { id: 'payment', tag: '场景 C', title: '密码与验证码', hint: '敏感输入，子女端自动脱敏' },
];

/** 子女端快捷语：称呼跟着当前求助的长辈走 */
export const quickPhrases = (elderName: string): string[] => [
  `${elderName}，点这个闪红框的按钮`,
  '这个是广告，别点它，点右上角叉号',
  '别急，慢慢来，点完告诉我',
];

export const DEFAULT_GUIDE_MESSAGE = '点这个闪红框的地方';

/** 子女保存指南时按当前场景给出的标题建议 */
export const GUIDE_TITLE_SUGGESTIONS: Record<SceneId, string> = {
  hospital: '手机挂号缴费怎么点',
  popup: '怎么关掉广告弹窗',
  payment: '支付时怎么输密码',
  screenshot: '这个页面怎么操作',
};

export const initialSceneState = (): SceneState => ({
  hospitalStep: 'home',
  popupStep: 'popup',
  infoPage: null,
  payStage: 'password',
  password: '',
  code: '',
  smsCode: null,
  smsHidden: false,
  countdown: 0,
  payError: null,
});
