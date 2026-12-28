# Zip Notes

Zip writes your meeting notes. Press record and he writes down what everyone says, then sums it up with the to-dos. It is a free Mac app from [markadamsaz.com](https://markadamsaz.com).

- **Private by default.** Sound is turned into text on your Mac. Summaries can be written on your Mac too.
- **Or bring your own AI.** Connect OpenRouter, OpenAI, Anthropic, Groq, Ollama or your own server. Only the written words of a meeting go to the one you pick.
- **Works with any call.** Zoom, Google Meet, Teams, or people in the same room.
- **No tracking.** No analytics, ads or accounts.

Always tell people before you record them, and get their OK.

## What you need

A Mac with Apple silicon (M1 or newer), macOS 14.2 or newer, and about 2 GB of free space for the AI models.

## Build it

You need Node, pnpm, Rust, CMake and Apple's command line tools.

```bash
cd frontend && pnpm install && cd ..
scripts/build-ffmpeg.sh /tmp
scripts/build_dmg.sh
```

The installer ends up in `dist/Zip Notes.dmg`.

## Credits

Zip Notes is based on [Meetily](https://github.com/Zackriya-Solutions/meetily) 0.5.1 by Zackriya Solutions, shared under the [MIT License](LICENSE.md). This version has a new look, a guided setup, its own terms and privacy policy, and no analytics or automatic updates. It is not made or endorsed by the Meetily project.

- [Terms of Service](frontend/public/legal/terms.md)
- [Privacy Policy](frontend/public/legal/privacy.md)
- [All credits](frontend/public/legal/credits.md)
