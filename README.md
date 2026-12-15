# TTS lab: Czech concatenative synthesis vs. Pocket TTS, all in the browser

Record a set of Czech sentences on your phone, build a unit-selection (concatenative) voice from them, and
compare it in a blind A/B test with [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) cloned from the
same recordings. Everything runs in the browser; recordings never leave the device (unless you pick the
optional OpenAI speech recognition with your own key).

**Live:** https://adam.chylek.eu/tts-lab/

## How it works
- **Prompts:** 300 Tatoeba sentences ordered greedily so the first ones cover as many diphones as possible,
  later ones add triphones (`tools/select_prompts.mjs`; rule filters + an LLM proofread for typos, foreign
  names and touchy content). 30 sentences cover ~half of the diphones.
- **Alignment:** rule-based Czech G2P (`g2p.js`: voicing assimilation, glottal stop, ...) + the MMS-300m CTC
  forced aligner (transformers.js) gives word and phone boundaries.
- **Check:** Whisper-small in the browser (or OpenAI `gpt-transcribe`, bring your own key) compares each take
  with its text; run it in one batch when you're done recording.
- **Text normalisation** (`normalize.js`): numbers with gender/plural agreement, dates, times, decimals,
  currencies and units, abbreviations, spelled-out acronyms, symbols, loanwords with hard di/ti/ni, rough English
  respelling, plus your own pronunciation lexicon ("word = how it is read") in the Data tab.
- **Concatenative synthesis:** ARTIC-style diphone unit selection: one Viterbi over mid-phone-to-mid-phone units,
  neighbours in a recording join for free, so whole words and phrases come out by themselves. Join cost from
  energy, F0 and MFCC, phrase-type target on phrase-final words, an anomaly badge for badly aligned units
  (ideas from the ARTIC papers of the University of West Bohemia). You can swap any unit by hand.
- **Pocket TTS:** the Czech model ([vvolhejn/pocket-tts-czech](https://huggingface.co/vvolhejn/pocket-tts-czech))
  exported to ONNX ([Failing9617/pocket-tts-czech-onnx](https://huggingface.co/Failing9617/pocket-tts-czech-onnx),
  ~213 MB, downloaded once) and run with onnxruntime-web in a worker, voice cloned from ~15 s of your takes.

- **kNN-VC** ([bshall/knn-vc](https://github.com/bshall/knn-vc)): Pocket's output is converted into your own voice by
  replacing every 20 ms frame of its WavLM features with the mean of the 4 most similar frames from your recordings,
  then vocoding (ONNX at [Failing9617/knn-vc-wavlm6-onnx](https://huggingface.co/Failing9617/knn-vc-wavlm6-onnx), ~193 MB).
  On the author's takes it lifted speaker similarity (ECAPA) from 0.40 to 0.52 (real recordings: 0.69).

## Run locally
`python3 server.py 8000` serves the app with the COOP/COEP headers multi-threading needs (on GitHub Pages
`coi-serviceworker.js` adds them). The microphone needs HTTPS or localhost.

## Credits and licenses
- This code: MIT (see LICENSE).
- Pocket TTS (Kyutai), Czech weights (Václav Volhejn), ONNX exporter and runtime
  ([thewh1teagle/pocket-tts-onnx](https://github.com/thewh1teagle/pocket-tts-onnx), bundled in
  `pocket-worker.js`): CC-BY 4.0. Training data ParCzech4Speech (ÚFAL, Charles University), CC-BY 4.0.
- Prompt sentences: [Tatoeba](https://tatoeba.org), CC-BY 2.0 FR.
- [coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker): MIT, Guido Zuidhof.
- kNN-VC (Stellenbosch University) and WavLM (Microsoft): MIT.
- Models loaded at runtime: Whisper-small (OpenAI, MIT) and MMS-300m forced aligner (Meta, CC-BY-NC 4.0)
  via [transformers.js](https://github.com/huggingface/transformers.js).
