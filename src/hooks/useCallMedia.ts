import { useEffect, useRef, useState } from 'react';

export interface CallMediaOptions {
  /** 通话是否已接通 */
  active: boolean;
  micOn: boolean;
  videoOn: boolean;
}

export interface CallMedia {
  /** 真实摄像头与麦克风的本地画面；没有设备或被拒绝时为 null */
  stream: MediaStream | null;
  /** 已无缝降级为演示模拟画面 */
  simulated: boolean;
  /** 降级原因，给用户看的一句话 */
  note: string | null;
  /** 麦克风是否真的在收音 */
  micLive: boolean;
}

const IDLE: CallMedia = { stream: null, simulated: false, note: null, micLive: false };

function stop(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/**
 * 通话媒体：开摄像头 / 麦克风时尝试拿真实本地画面。
 * 用户拒绝权限、电脑上没有摄像头或麦克风时绝不报错白屏，自动降级为演示模拟画面。
 */
export function useCallMedia({ active, micOn, videoOn }: CallMediaOptions): CallMedia {
  const [media, setMedia] = useState<CallMedia>(IDLE);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!active || (!micOn && !videoOn)) {
      stop(streamRef.current);
      streamRef.current = null;
      setMedia(IDLE);
      return;
    }
    let cancelled = false;
    const request = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('当前环境不支持摄像头');
        const stream = await navigator.mediaDevices.getUserMedia({ video: videoOn, audio: micOn });
        if (cancelled) {
          stop(stream);
          return;
        }
        stop(streamRef.current);
        streamRef.current = stream;
        setMedia({ stream, simulated: false, note: null, micLive: micOn });
      } catch {
        if (cancelled) return;
        stop(streamRef.current);
        streamRef.current = null;
        setMedia({
          stream: null,
          simulated: true,
          note: '没拿到摄像头或麦克风，已自动切换为演示画面',
          micLive: false,
        });
      }
    };
    void request();
    return () => {
      cancelled = true;
    };
  }, [active, micOn, videoOn]);

  useEffect(
    () => () => {
      stop(streamRef.current);
      streamRef.current = null;
    },
    [],
  );

  return media;
}
