// Zip Notes' own steps. The look and the key step come from intro.js. ZipIntro.tsx answers ask().
(async () => {
  const { el, svg, know, connected, link, keyStep } = Intro;
  const ask = (act, value = '') => window.parent.zipNotes(act, value);
  let state = await ask('state'), poll = 0, checked = false, other = false;
  const refresh = async () => { const now = await ask('state'), changed = JSON.stringify(now) !== JSON.stringify(state); state = now; return changed; };
  // The intro skips a redraw while Zip is walking in, so try again once he has arrived.
  const redraw = () => { if (Intro.redraw() === false) setTimeout(redraw, 150); };
  const says = (cls, text, delay) => { const p = el('p', { cls, textContent: text }); p.style.setProperty('--d', `${delay}s`); return p; };
  const gb = (mb) => (mb >= 1000 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);
  const online = () => state.key && state.provider === 'openrouter';
  const here = () => !online() && (state.local.ready || state.local.progress !== null);
  const busy = (what) => state[what].progress !== null;

  // A download that keeps itself up to date without redrawing the step, so nothing you are typing is lost.
  function getting(what, label) {
    const fill = el('i'), said = el('span'), box = el('div', { cls: 'getting' }, el('div', { cls: 'bar' }, fill), said);
    const show = () => { fill.style.width = `${state[what].progress || 0}%`; said.textContent = `${label} ${Math.round(state[what].progress || 0)}%`; };
    show();
    const timer = setInterval(async () => {
      if (!box.isConnected) return clearInterval(timer);
      await refresh();
      if (busy(what)) return show();
      clearInterval(timer);
      if (box.isConnected) { redraw(); if (state[what].ready) Intro.zip('big_jump'); }
    }, 1000);
    return box;
  }
  const trouble = (what) => state[what].trouble && el('p', { cls: 'trouble', role: 'alert', textContent: state[what].trouble });
  const go = async (act, value) => { await ask(act, value); await refresh(); redraw(); };

  const brain = keyStep('Zip Notes', { has: () => state.key && !other, open: (url) => ask('open', url),
    save: async (key) => { const problem = await ask('key', key); if (problem) throw new Error(problem); other = false; await refresh(); } });
  const keyCards = brain.card;
  const useHere = () => { other = false; go('local'); };
  Object.assign(brain, {
    title: () => (online() || (here() && !other) ? 'Zip has a brain' : 'Give Zip a brain'),
    text: () => (online() ? 'Next, pick the AI model he uses.' : here() && !other ? 'Your summaries are written on this Mac. Nothing goes to an AI company.' : other ? 'With OpenRouter, one account gives him hundreds of AI models.' : 'He needs one to write your summaries. Pick either one. You can switch later.'),
    next: () => (online() || here() ? 'Next' : ''),
    card() {
      if (online()) return [...keyCards(), link('Write summaries on this Mac instead', useHere)];
      if (here() && !other) return [
        state.local.ready ? connected('Zip thinks on this Mac', el('p', { textContent: 'It works without internet, and it is free.' })) : el('div', { cls: 'card' }, getting('local', 'Getting his brain.'), el('p', { cls: 'fine', textContent: 'You can keep going while it downloads.' })),
        link('Use OpenRouter instead', async () => { if (state.key) return go('model'); other = true; redraw(); })];
      if (other) return [...keyCards(), link('Go back to the choices', () => { other = false; redraw(); })];
      return [
        el('div', { cls: 'card' }, el('b', { textContent: 'On this Mac: free and private' }), el('p', { textContent: `One ${gb(state.local.size || 1200)} download. Good for short meetings. Slower, and simpler notes.` }), trouble('local'), el('button', { cls: 'go', type: 'button', textContent: 'Use this Mac', onclick: useHere })),
        el('div', { cls: 'card' }, el('b', { textContent: 'OpenRouter: smarter notes' }), el('p', { textContent: 'Uses an online AI. You pay OpenRouter for what you use.' }),
          el('button', { cls: 'go ghost', type: 'button', textContent: 'Use OpenRouter', onclick: () => { if (state.key) return go('model'); other = true; redraw(); } }))];
    },
  });

  // The Mac shows its own question. Say so while it is open, and show the answer as soon as it comes.
  const asking = {}, problem = {};
  async function askFor(what) {
    asking[what] = true; problem[what] = ''; redraw();
    try { await ask('allow', what); } catch (e) { problem[what] = String(e); }
    asking[what] = false; await refresh();
    if (Intro.step === 'allow') { redraw(); if (state[what] === 'on') Intro.zip(heard() ? 'big_jump' : 'hop'); }
  }
  const allow = (what, title, why) => el('div', { cls: 'allow' }, el('span', {}, el('b', { textContent: title }),
    el('small', { textContent: problem[what] || (asking[what] ? 'Your Mac is asking. Click Allow in its window.' : state[what] === 'off' ? 'It is off. Turn on Zip Notes in System Settings, then come back.' : why) })),
    state[what] === 'on' ? el('div', { cls: 'ok' }, svg('M5 12.5l4.5 4.5L19 7.5'), 'On')
      : el('button', { cls: 'go small', type: 'button', disabled: !!asking[what], textContent: asking[what] ? 'Waiting' : state[what] === 'off' ? 'Open Settings' : 'Allow', ariaLabel: `${state[what] === 'off' ? 'Open Settings for' : 'Allow'} ${title}`, onclick: () => askFor(what) }));
  const heard = () => state.mic === 'on' && state.audio === 'on';

  Intro.start({
    at: state.at, still: state.still, moved: (id) => ask('at', id),
    steps: [
      { id: 'meet', move: 'big_jump', title: 'Meet Zip', text: 'He takes notes in your meetings, so you can just be there.', next: 'Show me how' },
      { id: 'how', move: 'hop', title: 'Press record. Zip writes.', text: 'He writes down what everyone says, then gives you a short summary with the to-dos.',
        card: () => [el('div', { cls: 'card chatty', ariaHidden: 'true' }, says('', 'Can you send Sam the quote by Friday?', .8), says('u', 'Yes, I will do it Thursday.', 1.6), el('div', { cls: 'ask' }, el('span', { textContent: 'Send Sam the quote' }), el('b', { textContent: 'Thursday' })))] },
      { id: 'promise', move: 'look_around', title: 'A quick promise', text: 'Four things to know before Zip starts listening.',
        card: () => [el('div', { cls: 'card' },
          know(['Tell everyone before you record, and get their OK. In many places the law says you must.', 'Your recordings and notes are saved on this Mac. Mark never gets them.', 'If you pick an online AI, it gets the written words of a meeting to make your summary.', 'Zip can mishear. Check his notes before you count on them.']),
          el('div', { cls: 'read' }, link('Terms of Service', () => ask('read', 'terms')), link('Privacy Policy', () => ask('read', 'privacy')))),
        !state.agreed && el('label', { cls: 'agree' }, el('input', { type: 'checkbox', checked, onchange: (e) => { checked = e.target.checked; document.querySelector('.next').disabled = !checked; } }), el('span', { textContent: 'I am 18 or older, and I agree to the Terms of Service and Privacy Policy.' }))],
        next: () => (state.agreed ? 'Next' : 'I agree'), locked: () => !state.agreed, disabled: () => !state.agreed && !checked,
        proceed: async () => { if (!state.agreed) { await ask('agree', state.version); await refresh(); } } },
      { id: 'ears', move: 'hop', title: () => (state.ears.ready ? 'Zip can hear' : 'Give Zip his ears'),
        text: () => (state.ears.ready ? 'He turns talking into text right here on your Mac, even without internet.' : 'This is what turns talking into text. It runs on your Mac, so your recordings stay here.'),
        card: () => (state.ears.ready ? [connected('His ears are ready')] : [el('div', { cls: 'card' },
          ...(busy('ears') ? [getting('ears', 'Getting his ears.'), el('p', { cls: 'fine', textContent: 'You can keep going while it downloads.' })]
            : [el('p', { textContent: `One ${gb(state.ears.size || 670)} download from Hugging Face. It is free.` }), trouble('ears'), el('button', { cls: 'go', type: 'button', textContent: 'Download his ears', onclick: () => go('ears') })]))]),
        next: () => (state.ears.ready || busy('ears') ? 'Next' : ''), later: 'Do this later' },
      brain,
      { id: 'model', move: 'hop', title: () => (online() ? 'Pick any AI model' : 'Want more AI models?'), text: () => (online() ? 'A good low-cost one is already picked. Keep it, or search every model on OpenRouter.' : ''),
        card: () => (online() ? [el('div', { cls: 'card' }, modelList({ kind: 'text', load: async () => JSON.parse(await ask('models')).data, current: async () => (await ask('state')).model, choose: async (id) => { await ask('model', id); await refresh(); }, picked: () => Intro.zip('hop') }))]
          : [el('div', { cls: 'card' }, el('p', { textContent: 'With an OpenRouter key you can pick from hundreds of models. You can skip this and add one any time.' }), el('button', { cls: 'go', type: 'button', textContent: 'Add a key', onclick: () => { other = true; Intro.goTo('brain'); } }))]) },
      { id: 'sent', move: 'look_around', title: 'What Zip sends, and to whom', text: () => (online() ? 'Only when he makes a summary.' : 'Your meetings stay on this Mac.'),
        card: () => [el('div', { cls: 'card' }, el('p', { cls: 'sent', textContent: online()
          ? `The written words of that meeting, plus anything you add for the summary, go to OpenRouter. OpenRouter passes them to the company that runs ${state.model}. The sound recording never leaves this Mac.`
          : 'Nothing from your meetings is sent anywhere. The sound, the written words and the summary are all made and saved here.' }),
          el('p', { cls: 'fine', textContent: 'If you pick another AI company in Settings later, it gets the written words instead.' }))],
        next: 'I understand', enter: async () => { if (await refresh()) redraw(); } },
      { id: 'allow', move: 'look_around', title: () => (heard() ? 'Zip is ready to listen' : 'Let Zip listen'),
        text: () => (heard() ? '' : 'Your Mac asks before any app can do this. Click Allow both times.'),
        card: () => [el('div', { cls: 'card' }, allow('mic', 'Microphone', 'So he can hear you'), allow('audio', 'System audio', 'So he can hear everyone else on the call'),
          el('p', { cls: 'fine', textContent: 'He only listens while you are recording. He never looks at your screen.' }))],
        next: () => (heard() ? 'Next' : ''), later: 'Do this later',
        enter: () => { clearInterval(poll); poll = setInterval(async () => { if (await refresh() && Intro.step === 'allow') { redraw(); } }, 1000); },
        leave: () => clearInterval(poll) },
      { id: 'done', move: 'wave', title: "You're all set", text: 'When a meeting starts, press the red button.',
        card: () => [el('div', { cls: 'card' }, know(['Works with Zoom, Google Meet and Teams, or with people in the same room.', 'When you stop, your notes are saved in the list on the left.', 'Zip is also at the top of your screen, by the clock.']),
          busy('ears') && getting('ears', 'Still getting his ears.'))], next: 'Open Zip Notes' },
    ],
    finish: () => ask('finish'),
  });
})();
