import { useCallback, useEffect, useRef, useState } from 'react';

const SPEECH_RATE = 0.9;

function pickChineseVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang === 'zh-CN') ??
    voices.find((voice) => voice.lang.toLowerCase().startsWith('zh')) ??
    null
  );
}

/** 浏览器原生语音朗读：中文、语速略放慢。语速 0.9 接近子女耐心说话的速度 */
export function useSpeech() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [speaking, setSpeaking] = useState(false);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const currentRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!supported) return;
    const load = () => {
      voiceRef.current = pickChineseVoice();
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      window.speechSynthesis.cancel();
    };
  }, [supported]);

  const speak = useCallback(
    (text: string) => {
      if (!supported || !text) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = SPEECH_RATE;
      if (voiceRef.current) utterance.voice = voiceRef.current;
      currentRef.current = utterance;
      // cancel() 会异步触发上一条的事件，这里只认当前这条，避免朗读状态被旧事件覆盖
      utterance.onstart = () => {
        if (currentRef.current === utterance) setSpeaking(true);
      };
      utterance.onend = () => {
        if (currentRef.current === utterance) setSpeaking(false);
      };
      utterance.onerror = () => {
        if (currentRef.current === utterance) setSpeaking(false);
      };
      synth.speak(utterance);
    },
    [supported],
  );

  return { supported, speaking, speak };
}
