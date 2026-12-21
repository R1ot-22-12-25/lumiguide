import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, ExternalLink, Nfc, Plus, QrCode, RefreshCw, ShieldCheck, Smartphone, Trash2, X } from 'lucide-react';
import { toDataURL } from 'qrcode';
import { useRoomSync } from '../hooks/useRoomSync';
import { useGuide } from '../store/useGuideStore';
import {
  buildLink,
  isValidConfig,
  loadElders,
  loadLinkConfig,
  normalizeElder,
  normalizePin,
  normalizeRoom,
  randomPin,
  randomRoom,
  saveElders,
  saveLinkConfig,
  type LinkConfig,
} from '../utils/urlParams';

interface PairingModalProps {
  onClose: () => void;
}

/** 局域网 http 下没有剪贴板接口，退回旧接口保证「一键复制」可用 */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 继续走下面的兜底方案
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  return copied;
}

function Field({
  label,
  value,
  placeholder,
  onChange,
  onRandom,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onRandom: () => void;
}) {
  return (
    <label className="block">
      <span className="text-[12px] font-bold text-stone-600">{label}</span>
      <div className="mt-1 flex gap-1.5">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="h-9 min-w-0 flex-1 rounded-lg border border-stone-300 px-2.5 text-[14px] font-bold tracking-wider text-stone-800 outline-none focus:border-elder-orange"
        />
        <button
          type="button"
          onClick={onRandom}
          title="随机生成"
          className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-stone-300 px-2 text-[12px] font-bold text-stone-600 hover:bg-stone-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          随机
        </button>
      </div>
    </label>
  );
}

function LinkActions({ link, copied, onCopy }: { link: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={onCopy}
        className="flex h-8 items-center gap-1 rounded-lg bg-stone-900 px-2.5 text-[12px] font-bold text-white hover:bg-stone-800"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? '已复制' : '复制链接'}
      </button>
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        className="flex h-8 items-center gap-1 rounded-lg border border-stone-300 px-2.5 text-[12px] font-bold text-stone-600 hover:bg-stone-100"
      >
        <ExternalLink className="h-3.5 w-3.5" />
        打开
      </a>
    </div>
  );
}

function QrImage({ url, alt }: { url: string | null; alt: string }) {
  if (!url) return <div className="h-[116px] w-[116px] shrink-0 rounded-lg bg-stone-100" />;
  return <img src={url} alt={alt} className="h-[116px] w-[116px] shrink-0 rounded-lg border border-stone-200" />;
}

/**
 * 「真机联机 / NFC」弹窗：1 个家庭房间号 + 1 个亲情口令 + 1 个子女端入口，
 * 外加一张「长辈专属 NFC 贴纸列表」，每位长辈一张贴纸、各自的称呼。
 */
export function PairingModal({ onClose }: PairingModalProps) {
  const { link, label, triggerNfcWake, updateLink } = useRoomSync();
  const { setActiveElderName } = useGuide();
  const [config, setConfig] = useState<LinkConfig>(() => loadLinkConfig());
  const [elders, setElders] = useState<string[]>(() => loadElders());
  const [selected, setSelected] = useState<string>(() => link?.elder ?? loadElders()[0] ?? '');
  const [draft, setDraft] = useState('');
  const [childQr, setChildQr] = useState<string | null>(null);
  const [elderQr, setElderQr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const valid = isValidConfig(config);
  const childLink = buildLink({ mode: 'child', room: config.room, pin: config.pin, nfc: false, elder: null });
  const elderLink = buildLink({
    mode: 'parent',
    room: config.room,
    pin: config.pin,
    nfc: true,
    elder: selected || null,
  });
  const changed =
    link !== null && (link.room !== config.room || link.pin !== config.pin || (link.elder ?? '') !== selected);

  useEffect(() => {
    if (valid) saveLinkConfig(config);
  }, [config, valid]);

  useEffect(() => {
    saveElders(elders);
  }, [elders]);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    void toDataURL(childLink, { width: 168, margin: 1 })
      .then((url) => {
        if (!cancelled) setChildQr(url);
      })
      .catch(() => {
        if (!cancelled) setChildQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [childLink, valid]);

  useEffect(() => {
    if (!valid || !selected) return;
    let cancelled = false;
    void toDataURL(elderLink, { width: 168, margin: 1 })
      .then((url) => {
        if (!cancelled) setElderQr(url);
      })
      .catch(() => {
        if (!cancelled) setElderQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [elderLink, valid, selected]);

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyText(text);
    setCopied(ok ? key : null);
    window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1800);
  };

  const addElder = () => {
    const name = normalizeElder(draft);
    if (!name) return;
    setDraft('');
    if (elders.includes(name)) {
      setSelected(name);
      return;
    }
    setElders([...elders, name]);
    setSelected(name);
  };

  const removeElder = (name: string) => {
    const rest = elders.filter((item) => item !== name);
    setElders(rest);
    if (selected === name) setSelected(rest[0] ?? '');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-stone-900 text-white">
            <QrCode className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-extrabold text-stone-800">真机联机 / NFC 配置</h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-stone-500">
              一个家庭房间号 + 一个亲情口令：子女端一个入口接听全家的求助，每位长辈一张专属 NFC 贴纸。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field
            label="家庭房间号（4–12 位字母数字）"
            value={config.room}
            placeholder="HOME01"
            onChange={(room) => setConfig({ ...config, room: normalizeRoom(room) })}
            onRandom={() => setConfig({ ...config, room: randomRoom() })}
          />
          <Field
            label="亲情口令（4 位数字）"
            value={config.pin}
            placeholder="2580"
            onChange={(pin) => setConfig({ ...config, pin: normalizePin(pin) })}
            onRandom={() => setConfig({ ...config, pin: randomPin() })}
          />
        </div>
        {!valid && (
          <p className="mt-1.5 text-[12px] font-bold text-red-500">房间号需 4–12 位字母数字，口令需 4 位数字</p>
        )}

        {link && (
          <div className="mt-2 flex items-center gap-2 rounded-xl bg-stone-100 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-stone-600">
              {label || '联机中'}
            </span>
            {changed && valid && (
              <button
                type="button"
                onClick={() =>
                  updateLink({ ...link, room: config.room, pin: config.pin, elder: selected || null })
                }
                className="h-8 shrink-0 rounded-lg bg-elder-orange px-2.5 text-[12px] font-extrabold text-white"
              >
                应用并重连
              </button>
            )}
          </div>
        )}

        {valid && (
          <>
            <section className="mt-3 rounded-2xl border border-stone-200 p-3">
              <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-stone-800">
                <Smartphone className="h-4 w-4 text-elder-orange" />
                子女端 · 统一接听入口
              </p>
              <div className="mt-2 flex gap-3">
                <QrImage url={childQr} alt="子女端链接二维码" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-stone-500">子女只需要这一个入口，就能接听全家所有长辈的求助。</p>
                  <p className="mt-1 break-all rounded-lg bg-stone-50 p-2 text-[11px] leading-relaxed text-stone-500">
                    {childLink}
                  </p>
                  <LinkActions
                    link={childLink}
                    copied={copied === 'child'}
                    onCopy={() => void handleCopy('child', childLink)}
                  />
                </div>
              </div>
            </section>

            <section className="mt-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-3">
              <p className="flex items-center gap-1.5 text-[13px] font-extrabold text-stone-800">
                <Nfc className="h-4 w-4 text-elder-orange" />
                长辈专属 NFC 贴纸
              </p>
              <p className="mt-0.5 text-[12px] text-stone-500">一位长辈一张贴纸：碰一下就以 TA 的身份呼叫孩子。</p>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {elders.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelected(name)}
                    className={`h-8 rounded-full px-3 text-[13px] font-bold transition-colors ${
                      name === selected
                        ? 'bg-elder-orange text-white'
                        : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>

              <div className="mt-2 flex gap-1.5">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    addElder();
                  }}
                  placeholder="添加亲属，如：大姨、二叔、姥姥"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2.5 text-[13px] text-stone-800 outline-none focus:border-elder-orange"
                />
                <button
                  type="button"
                  onClick={addElder}
                  className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-stone-900 px-2.5 text-[12px] font-bold text-white hover:bg-stone-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加
                </button>
              </div>

              {selected ? (
                <div className="mt-2.5 rounded-xl bg-white p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] font-extrabold text-stone-700">{selected}的贴纸链接</p>
                    <button
                      type="button"
                      onClick={() => removeElder(selected)}
                      className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-bold text-stone-400 hover:bg-stone-100 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      删除{selected}
                    </button>
                  </div>
                  <div className="mt-1.5 flex gap-3">
                    <QrImage url={elderQr} alt={`${selected}的 NFC 贴纸二维码`} />
                    <div className="min-w-0 flex-1">
                      <p className="break-all rounded-lg bg-stone-50 p-2 text-[11px] leading-relaxed text-stone-500">
                        {elderLink}
                      </p>
                      <LinkActions
                        link={elderLink}
                        copied={copied === 'elder'}
                        onCopy={() => void handleCopy('elder', elderLink)}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveElderName(selected);
                      triggerNfcWake();
                      onClose();
                    }}
                    className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-elder-orange text-[13px] font-extrabold text-white hover:bg-orange-600"
                  >
                    <Nfc className="h-4 w-4" />
                    模拟{selected}碰一碰（没有贴纸也能体验）
                  </button>
                  <ol className="mt-2 space-y-0.5 text-[12px] leading-relaxed text-stone-600">
                    <li>1. 手机上装一个 NFC 写入工具（如 NFC TagWriter），选择「写入网址 / URL」。</li>
                    <li>2. 粘贴上面{selected}的贴纸链接，写进一张 NFC 贴纸。</li>
                    <li>3. {selected}把贴纸贴在手机背面或桌面，一碰即可唤醒并自动呼叫孩子。</li>
                  </ol>
                </div>
              ) : (
                <p className="mt-2 rounded-xl bg-white p-3 text-[12px] font-bold text-stone-500">
                  还没有长辈，请先在上面添加一位。
                </p>
              )}
            </section>

            <section className="mt-3 flex items-start gap-2 rounded-2xl bg-emerald-50 p-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <p className="text-[12px] font-bold leading-relaxed text-emerald-900">
                安全说明：采用亲情白名单校验——只有知道家庭房间号与 4 位亲情口令的设备才能接入。
                陌生设备口令不匹配会被直接拒绝并断开，界面提示「已拦截未授权访问：亲情口令不匹配」。
                画面与语音点对点直连，不经过任何服务器存储。
              </p>
            </section>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
