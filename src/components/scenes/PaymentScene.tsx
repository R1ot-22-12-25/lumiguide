import type { ReactNode } from 'react';
import { Delete } from 'lucide-react';
import type { SceneComponentProps } from '../../types';
import { SceneHeader, SuccessCard } from './shared';

const PASSWORD_LENGTH = 6;
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function KeyButton({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="flex h-[50px] items-center justify-center rounded-xl bg-white text-[26px] font-bold text-stone-800 shadow-sm active:bg-stone-100"
    >
      {children}
    </button>
  );
}

/** 场景 C：密码与验证码敏感输入页。子女端会自动对密码、验证码、键盘和短信横幅脱敏 */
export function PaymentScene({ scene, update, onExit }: SceneComponentProps) {
  if (scene.payStage === 'done') {
    return <SuccessCard title="支付成功" detail="已支付 ¥ 32.00" action="完成" zone="pay-done" onDone={onExit} />;
  }

  const enteringCode = scene.payStage === 'code';

  const pressDigit = (digit: string) => {
    if (!enteringCode) {
      if (scene.password.length >= PASSWORD_LENGTH) return;
      const password = scene.password + digit;
      update(password.length === PASSWORD_LENGTH ? { password, payStage: 'code' } : { password });
      return;
    }
    if (!scene.smsCode) {
      update({ payError: '请先点「获取验证码」' });
      return;
    }
    if (scene.code.length >= scene.smsCode.length) return;
    const code = scene.code + digit;
    if (code.length < scene.smsCode.length) {
      update({ code, payError: null });
      return;
    }
    if (code === scene.smsCode) update({ code, payStage: 'done', payError: null });
    else update({ code: '', payError: '验证码不对，请重新输入' });
  };

  const pressBackspace = () => {
    if (enteringCode) update({ code: scene.code.slice(0, -1), payError: null });
    else update({ password: scene.password.slice(0, -1) });
  };

  const sendCode = () => {
    update({
      smsCode: String(Math.floor(100000 + Math.random() * 900000)),
      smsHidden: false,
      countdown: 60,
      payError: null,
    });
  };

  return (
    <div className="relative flex h-full flex-col bg-[#F5F7FA]">
      <SceneHeader title="确认支付" zone="pay-exit" onBack={onExit} />
      {scene.smsCode && !scene.smsHidden && (
        <button
          type="button"
          data-privacy-zone="sms"
          data-privacy-zone-label="短信验证码"
          onClick={() => update({ smsHidden: true })}
          className="absolute inset-x-2 top-2 z-10 rounded-2xl bg-stone-900/95 px-4 py-3 text-left text-white shadow-lg"
        >
          <span className="block text-[15px] text-stone-300">短信 · 市中心医院（点此收起）</span>
          <span className="block text-[20px] font-bold">您的验证码为 {scene.smsCode}，5 分钟内有效</span>
        </button>
      )}
      <div className="flex-1 px-3 pt-2">
        <div className="rounded-2xl bg-white p-2.5 text-center shadow-sm">
          <p className="text-[16px] text-stone-500">心血管内科 · 门诊挂号</p>
          <p className="text-[30px] font-extrabold leading-tight text-stone-900">¥ 32.00</p>
          <p className="text-[15px] text-stone-500">医保个人账户（尾号 8812）</p>
        </div>

        <div
          data-privacy-zone="password"
          data-privacy-zone-label="支付密码"
          className="mt-2 rounded-2xl bg-white p-3 shadow-sm"
        >
          <p className="text-[18px] font-bold text-stone-700">
            支付密码 <span className="text-[15px] font-normal text-stone-400">（6 位）</span>
          </p>
          <div className="mt-2 grid grid-cols-6 gap-2">
            {Array.from({ length: PASSWORD_LENGTH }, (_, index) => (
              <div
                key={index}
                className={`flex h-[44px] items-center justify-center rounded-lg border-2 ${
                  index === scene.password.length && !enteringCode ? 'border-elder-green' : 'border-stone-300'
                }`}
              >
                {scene.password[index] && <span className="h-3.5 w-3.5 rounded-full bg-stone-800" />}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-2 rounded-2xl bg-white p-3 shadow-sm">
          <p className="text-[18px] font-bold text-stone-700">短信验证码</p>
          <div className="mt-2 flex gap-2">
            <div
              data-privacy-zone="code"
              data-privacy-zone-label="验证码"
              className={`flex h-[56px] flex-1 items-center justify-center rounded-xl border-2 text-[28px] font-bold tracking-widest ${
                enteringCode ? 'border-elder-green' : 'border-stone-300'
              }`}
            >
              {scene.code || <span className="text-[18px] font-normal text-stone-300">请输入</span>}
            </div>
            <button
              type="button"
              data-zone="pay-sms"
              data-zone-label="获取验证码"
              onClick={sendCode}
              disabled={scene.countdown > 0}
              className="h-[56px] w-[112px] rounded-xl bg-elder-green text-[18px] font-bold text-white disabled:bg-stone-300"
            >
              {scene.countdown > 0 ? `${scene.countdown} 秒后重发` : '获取验证码'}
            </button>
          </div>
          <p className="mt-1 min-h-[20px] text-[16px] font-bold text-red-600">{scene.payError}</p>
        </div>
      </div>

      <div
        data-privacy-zone="keypad"
        data-privacy-zone-label="密码键盘"
        className="grid shrink-0 grid-cols-3 gap-2 bg-stone-200 p-2"
      >
        {DIGITS.map((digit) => (
          <KeyButton key={digit} onPress={() => pressDigit(digit)}>
            {digit}
          </KeyButton>
        ))}
        <span />
        <KeyButton onPress={() => pressDigit('0')}>0</KeyButton>
        <KeyButton onPress={pressBackspace}>
          <Delete className="h-7 w-7" />
        </KeyButton>
      </div>
    </div>
  );
}
