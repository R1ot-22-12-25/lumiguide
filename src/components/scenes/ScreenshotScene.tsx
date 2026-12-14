export function ScreenshotScene({ url }: { url: string | null }) {
  if (!url) {
    return (
      <div className="flex h-full items-center justify-center bg-stone-900 px-8 text-center text-[20px] text-stone-400">
        请先在顶部点击「上传真实截图」
      </div>
    );
  }
  return (
    <img
      src={url}
      alt="上传的真实手机截图"
      draggable={false}
      className="h-full w-full bg-stone-900 object-contain"
    />
  );
}
