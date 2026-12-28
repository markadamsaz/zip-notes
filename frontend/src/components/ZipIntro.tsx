'use client';

import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import ReactMarkdown from 'react-markdown';
import { showLegal, type LegalDoc } from '@/lib/zip-intro';

const EARS = 'parakeet-tdt-0.6b-v3-int8';

interface Download { ready: boolean; progress: number | null; size: number; trouble: string }
const waiting = (): Download => ({ ready: false, progress: null, size: 0, trouble: '' });

type Ask = (act: string, value?: string) => Promise<unknown>;
declare global { interface Window { zipNotes?: Ask } }

/**
 * Zip's intro, the same one his other apps have. The pages live in public/welcome and ask this
 * component for everything through window.zipNotes. They are shown in a frame of our own page.
 */
export function ZipIntro({ onDone }: { onDone: () => void }) {
  const ears = useRef(waiting());
  const local = useRef(waiting());
  const localName = useRef('');
  const done = useRef(onDone);
  done.current = onDone;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stops = [
      listen<{ modelName: string; progress: number; status: string }>('parakeet-model-download-progress', ({ payload }) => {
        if (payload.modelName !== EARS) return;
        ears.current.progress = payload.status === 'cancelled' ? null : payload.progress;
      }),
      listen<{ modelName: string }>('parakeet-model-download-complete', ({ payload }) => {
        if (payload.modelName === EARS) Object.assign(ears.current, { ready: true, progress: null });
      }),
      listen<{ model: string; progress: number; status: string }>('builtin-ai-download-progress', ({ payload }) => {
        if (payload.model !== localName.current) return;
        if (payload.status === 'completed') Object.assign(local.current, { ready: true, progress: null });
        else local.current.progress = payload.status === 'downloading' ? payload.progress : null;
      }),
    ];

    const fetchModel = (to: Download, command: string, modelName: string) => {
      if (to.ready || to.progress !== null) return;
      Object.assign(to, { progress: 0, trouble: '' });
      invoke(command, { modelName })
        .then(() => Object.assign(to, { ready: true, progress: null }))
        .catch((error) => {
          if (/already/i.test(String(error))) return;
          Object.assign(to, { progress: null, trouble: "That download stopped. Check your internet and your free space, then try again." });
        });
    };

    const state = async () => {
      const now = await invoke<Record<string, unknown>>('zip_state');
      if (now.agreed) {
        // Only after the terms: until then the app refuses these.
        const heard = await invoke<Array<{ name: string; size_mb: number; status: unknown }>>('parakeet_get_available_models').catch(() => []);
        const ear = heard.find((m) => m.name === EARS);
        if (ear) {
          ears.current.size = ear.size_mb;
          if (ear.status === 'Available') Object.assign(ears.current, { ready: true, progress: null });
        }
        localName.current ||= await invoke<string>('builtin_ai_get_recommended_model').catch(() => '');
        const models = await invoke<Array<{ name: string; size_mb: number; status: { type: string } }>>('builtin_ai_list_models').catch(() => []);
        const mine = models.find((m) => m.name === localName.current);
        if (mine) {
          local.current.size = mine.size_mb;
          if (mine.status.type === 'available') Object.assign(local.current, { ready: true, progress: null });
        }
      }
      return { ...now, ears: { ...ears.current }, local: { ...local.current }, still: false };
    };

    window.zipNotes = async (act, value = '') => {
      switch (act) {
        case 'state': return state();
        case 'at': return invoke('zip_at', { step: value });
        case 'read': return showLegal(value as LegalDoc);
        case 'open': return invoke('open_external_url', { url: value });
        case 'agree': return invoke('zip_agree', { version: value });
        case 'key':
          // The key goes straight to the app. This page never gets it back.
          try { await invoke('zip_save_key', { key: value }); return ''; } catch (error) { return String(error); }
        case 'models': return invoke('zip_models');
        case 'model': return invoke('zip_model', { provider: 'openrouter', model: value });
        case 'local':
          await invoke('zip_model', { provider: 'builtin-ai', model: localName.current });
          return fetchModel(local.current, 'builtin_ai_download_model', localName.current);
        case 'ears': return fetchModel(ears.current, 'parakeet_download_model', EARS);
        case 'allow': return invoke('zip_allow', { what: value });
        case 'finish':
          await invoke('zip_finish');
          return done.current();
      }
    };
    setReady(true);
    return () => {
      delete window.zipNotes;
      stops.forEach((stop) => void stop.then((off) => off()));
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[1000] bg-blue-600">
      {ready && <iframe src="/welcome/welcome.html" title="Meet Zip" className="h-full w-full border-0" />}
    </div>
  );
}

const TITLES: Record<LegalDoc, string> = { terms: 'Terms of Service', privacy: 'Privacy Policy', credits: 'Credits' };

/** The terms, privacy policy and credits, over anything else that is open. */
export function LegalSheet() {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const [text, setText] = useState('');
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const show = (event: Event) => setDoc((event as CustomEvent<LegalDoc>).detail);
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setDoc(null); };
    window.addEventListener('zip-legal', show);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('zip-legal', show); window.removeEventListener('keydown', key); };
  }, []);

  useEffect(() => {
    if (!doc) return;
    setText('');
    close.current?.focus();
    fetch(`/legal/${doc}.md`).then((r) => r.text()).then(setText).catch(() => setText("This page didn't open. You can also read it at [markadamsaz.com](https://markadamsaz.com)."));
  }, [doc]);

  if (!doc) return null;
  return (
    <div className="pointer-events-auto fixed inset-0 z-[1100] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label={TITLES[doc]}>
      <div className="flex items-center justify-between border-b border-gray-200 px-6 py-3">
        <h2 className="text-lg font-semibold text-gray-900">{TITLES[doc]}</h2>
        <button ref={close} type="button" onClick={() => setDoc(null)} className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Done</button>
      </div>
      <div className="flex-1 select-text overflow-y-auto px-6 py-8">
        <article className="prose mx-auto max-w-2xl text-gray-900">
          <ReactMarkdown components={{
            h1: () => null,
            a: ({ href, children }) => <button type="button" className="text-blue-700 underline" onClick={() => href && void invoke('open_external_url', { url: href })}>{children}</button>,
          }}>{text}</ReactMarkdown>
        </article>
      </div>
    </div>
  );
}
