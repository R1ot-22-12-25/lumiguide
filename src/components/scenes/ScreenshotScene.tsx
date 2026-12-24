import { useEffect, useRef, useState, type ReactNode } from 'react';

interface ScreenshotSceneProps {
  url: string | null;
  /** 画在图片真实内容矩形里的浮层：标注百分比必须与真机整屏像素 1:1 对应 */
  overlay?: ReactNode;
}

/**
 * 真实屏幕画面（用户上传的截图 / 安卓真机推来的实时帧）。
 * 图片按原始宽高比等比缩放、完整放进可用区域，不裁切也不拉伸；
 * 带 data-shot-content 的容器盒子就是图片真实绘制的内容矩形，
 * 标注坐标一律相对它换算，红框才能与安卓真机的整屏像素 1:1 对应。
 */
export function ScreenshotScene({ url, overlay }: ScreenshotSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => setHost({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 按原始宽高比等比缩放：宽高都不超过可用区域，剩下的就是黑边留白
  const scale =
    natural && host.width > 0 && host.height > 0
      ? Math.min(host.width / natural.width, host.height / natural.height)
      : 0;
  const width = natural ? Math.max(1, natural.width * scale) : 0;
  const height = natural ? Math.max(1, natural.height * scale) : 0;

  return (
    <div ref={hostRef} className="relative h-full w-full overflow-hidden bg-stone-900">
      {!url ? (
        <div className="flex h-full items-center justify-center px-8 text-center text-[20px] text-stone-400">
          请先在顶部点击「上传真实截图」
        </div>
      ) : (
        <div
          data-shot-content
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ width, height }}
        >
          <img
            src={url}
            alt="上传的真实手机截图"
            draggable={false}
            className="block h-full w-full object-contain"
            onLoad={(event) => {
              const image = event.currentTarget;
              setNatural((prev) =>
                prev && prev.width === image.naturalWidth && prev.height === image.naturalHeight
                  ? prev
                  : { width: image.naturalWidth, height: image.naturalHeight },
              );
            }}
          />
          {overlay}
        </div>
      )}
    </div>
  );
}
