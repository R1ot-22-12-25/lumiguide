import { useState } from 'react';
import { X } from 'lucide-react';
import { clearAiConfig, isApiConfigured, loadAiConfig, saveAiConfig, type AiConfig } from '../utils/aiVision';

interface AiSettingsDrawerProps {
  onClose: () => void;
}

const FIELDS: { key: keyof AiConfig; label: string; placeholder: string; type: string }[] = [
  { key: 'baseUrl', label: '接口地址（兼容 OpenAI）', placeholder: 'https://api.openai.com/v1', type: 'text' },
  { key: 'apiKey', label: 'API Key', placeholder: 'sk-...', type: 'password' },
  { key: 'model', label: '模型名称', placeholder: 'gpt-4o-mini', type: 'text' },
];

/** 顶部栏的 AI 设置抽屉：临时填写的接口配置只存在本机 localStorage，不上传 */
export function AiSettingsDrawer({ onClose }: AiSettingsDrawerProps) {
  const [form, setForm] = useState<AiConfig>(() => loadAiConfig());
  const [status, setStatus] = useState<string | null>(null);

  const handleClear = () => {
    clearAiConfig();
    setForm(loadAiConfig());
    setStatus('已清除本机配置');
  };

  return (
    <div className="absolute right-3 top-full z-50 mt-1 w-[320px] rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl">
      <div className="flex items-center justify-between">
        <p className="text-[14px] font-extrabold text-stone-800">AI 视觉模型设置</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1 text-[12px] leading-relaxed text-stone-500">
        留空则使用演示模式（本地预设分析）。这里填的配置只保存在本机浏览器。
      </p>

      {FIELDS.map(({ key, label, placeholder, type }) => (
        <label key={key} className="mt-2 block">
          <span className="text-[12px] font-bold text-stone-600">{label}</span>
          <input
            type={type}
            value={form[key]}
            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
            placeholder={placeholder}
            className="mt-1 h-9 w-full rounded-lg border border-stone-300 px-2.5 text-[13px] text-stone-800 outline-none focus:border-elder-orange"
          />
        </label>
      ))}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => {
            saveAiConfig(form);
            setStatus('已保存到本机');
          }}
          className="h-9 flex-1 rounded-lg bg-elder-orange text-[13px] font-bold text-white"
        >
          保存
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="h-9 flex-1 rounded-lg border border-stone-300 text-[13px] font-bold text-stone-600 hover:bg-stone-100"
        >
          清除本机配置
        </button>
      </div>

      <p className="mt-2 text-[12px] font-bold text-stone-500">
        {status ? `${status} · ` : ''}
        {isApiConfigured(form) ? `当前：已接入 ${form.model}` : '当前：演示模式（未配置接口）'}
      </p>
    </div>
  );
}
