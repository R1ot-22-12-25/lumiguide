import { CalendarCheck, ClipboardList, Crown, FileText, Gift, Hospital, ShoppingBag } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SceneComponentProps } from '../../types';
import { InfoPage, SceneHeader, SuccessCard } from './shared';

const SERVICES: { id: string; title: string; icon: LucideIcon }[] = [
  { id: 'book', title: '预约挂号', icon: CalendarCheck },
  { id: 'today', title: '当日挂号', icon: ClipboardList },
  { id: 'report', title: '报告查询', icon: FileText },
  { id: 'ward', title: '住院服务', icon: Hospital },
];

const openService = (title: string) => ({
  infoPage: {
    title,
    lines: ['这是演示页面，挂号缴费请点左上角返回。', '回到上一页后，找「去缴费」按钮。'],
  },
});

function HospitalHome({ update, onExit }: SceneComponentProps) {
  return (
    <div className="flex h-full flex-col bg-[#F5F7FA]">
      <SceneHeader title="市中心医院 · 挂号缴费" zone="hospital-exit" onBack={onExit} />
      <div className="flex-1 space-y-3 overflow-hidden px-3 pt-3">
        <button
          type="button"
          data-zone="hospital-ad"
          data-zone-label="广告横幅"
          onClick={() =>
            update({
              infoPage: { title: '体检套餐广告', lines: ['限时 5 折体检套餐，点击即可预约。', '这是广告，不是挂号缴费入口。'] },
            })
          }
          className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 px-4 py-3 text-left text-white shadow"
        >
          <Gift className="h-9 w-9 shrink-0" />
          <span className="flex-1">
            <span className="block text-[21px] font-bold leading-tight">体检套餐 限时 5 折</span>
            <span className="block text-[16px] opacity-90">广告 · 立即抢购</span>
          </span>
        </button>

        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[18px] text-stone-500">待缴费订单</span>
            <span className="text-[20px] font-bold text-red-600">¥ 32.00</span>
          </div>
          <p className="mt-1 text-[22px] font-bold text-stone-800">心血管内科 · 门诊</p>
          <p className="text-[18px] text-stone-500">王建国 主任医师 · 今天上午</p>
          <button
            type="button"
            data-zone="hospital-pay"
            data-zone-label="去缴费"
            onClick={() => update({ hospitalStep: 'pay' })}
            className="mt-3 h-[56px] w-full rounded-xl border-2 border-elder-green text-[22px] font-bold text-elder-green active:bg-elder-green/10"
          >
            去缴费
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {SERVICES.map(({ id, title, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-zone={`hospital-${id}`}
              data-zone-label={title}
              onClick={() => update(openService(title))}
              className="flex h-[72px] items-center gap-3 rounded-2xl bg-white px-4 text-[20px] font-bold text-stone-700 shadow-sm active:bg-stone-100"
            >
              <Icon className="h-7 w-7 text-elder-green" />
              {title}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-zone="hospital-vip"
          data-zone-label="开通 VIP 免排队"
          onClick={() =>
            update({ infoPage: { title: '开通 VIP 免排队', lines: ['会员权益介绍（演示）。', '这不是缴费入口，缴费请返回上一页。'] } })
          }
          className="flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 text-[20px] font-bold text-white shadow"
        >
          <Crown className="h-6 w-6" />
          开通 VIP 免排队
        </button>

        <button
          type="button"
          data-zone="hospital-pharmacy"
          data-zone-label="附近药店广告"
          onClick={() =>
            update({ infoPage: { title: '附近药店', lines: ['满 100 减 20 优惠券（广告）。', '这不是缴费入口，缴费请返回上一页。'] } })
          }
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-orange-400 bg-orange-50 text-[19px] font-bold text-elder-orange"
        >
          <ShoppingBag className="h-6 w-6" />
          附近药店 满 100 减 20
        </button>
      </div>
    </div>
  );
}

function HospitalPay({ update }: SceneComponentProps) {
  return (
    <div className="flex h-full flex-col bg-[#F5F7FA]">
      <SceneHeader title="确认缴费" zone="hospital-pay-back" onBack={() => update({ hospitalStep: 'home' })} />
      <div className="px-4 pt-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-[18px] text-stone-500">缴费金额</p>
          <p className="text-[40px] font-extrabold leading-tight text-stone-900">¥ 32.00</p>
          <div className="mt-2 space-y-1 border-t border-stone-100 pt-2 text-[20px] text-stone-600">
            <p>心血管内科 · 门诊</p>
            <p>王建国 主任医师</p>
            <p>支付方式：医保个人账户</p>
          </div>
        </div>
        <button
          type="button"
          data-zone="hospital-confirm"
          data-zone-label="确认支付"
          onClick={() => update({ hospitalStep: 'done' })}
          className="mt-6 h-[72px] w-full rounded-2xl bg-elder-green text-[26px] font-bold text-white shadow"
        >
          确认支付
        </button>
        <button
          type="button"
          data-zone="hospital-cancel"
          data-zone-label="取消"
          onClick={() => update({ hospitalStep: 'home' })}
          className="mt-3 h-[60px] w-full rounded-2xl border-2 border-stone-300 text-[22px] font-bold text-stone-600"
        >
          取消
        </button>
      </div>
    </div>
  );
}

/** 场景 A：医院挂号缴费页。多个干扰按钮 + 一个「去缴费」目标按钮 */
export function HospitalScene(props: SceneComponentProps) {
  const { scene, update } = props;
  if (scene.infoPage) {
    return <InfoPage title={scene.infoPage.title} lines={scene.infoPage.lines} onBack={() => update({ infoPage: null })} />;
  }
  if (scene.hospitalStep === 'pay') return <HospitalPay {...props} />;
  if (scene.hospitalStep === 'done') {
    return (
      <SuccessCard
        title="缴费成功"
        detail="已支付 ¥ 32.00"
        action="返回挂号页"
        zone="hospital-done"
        onDone={() => update({ hospitalStep: 'home' })}
      />
    );
  }
  return <HospitalHome {...props} />;
}
