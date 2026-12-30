# AYRA avatar: animation and integration reference

## How it fits together

```text
words / sound ─► voice.ts (state) ─► ayra-figure.tsx (one AvatarFrame per screen frame) ─► body
                                                        ├─ ayra-3d.ts   her portrait (today)
                                                        └─ ayra-vrm.ts  AYRA.vrm (when one exists)
```

| File                                  | Job                                                            |
| ------------------------------------- | -------------------------------------------------------------- |
| `src/lib/ceo/voice.ts`                | State, speech, listening, STOP / WAIT / CONTINUE, interruption |
| `src/lib/ceo/avatar/frame.ts`         | `AvatarFrame`, the contract between state and body             |
| `src/lib/ceo/avatar/mood.ts`          | Keyword reading of the feeling of a sentence                   |
| `src/lib/ceo/avatar/audio-lipsync.ts` | Lip shape and jaw from real sound                              |
| `src/lib/ceo/avatar/vrm-map.ts`       | `AvatarFrame` to VRM bones and expressions                     |
| `src/lib/ceo/avatar/config.ts`        | `AYRA_VRM_URL`                                                 |

## Loading AYRA.vrm

1. Upload the file as a project asset.
2. Set `AYRA_VRM_URL` in `config.ts` to its address.

The model must be VRM 1.0. It replaces the portrait once loaded. If it is missing, broken or
not 1.0, the portrait stays. Missing bones or expressions are logged in the browser console.
Camera framing and arm angle may need tuning for the real model.

## Humanoid bones

VRM 1.0 itself requires `hips`, `spine`, `head` and the arm, hand, leg and foot bones. It treats
`neck`, `chest`, the shoulders, eyes and jaw as optional. AYRA needs more of them:

| Bone                            | AYRA     | Driven by                                      |
| ------------------------------- | -------- | ---------------------------------------------- |
| `head`                          | needed   | 60% of head yaw, pitch, roll                   |
| `neck`                          | needed   | 40% of head yaw, pitch, roll                   |
| `chest`                         | needed   | breathing                                      |
| `spine`                         | needed   | a little of breathing and yaw                  |
| `leftShoulder`, `rightShoulder` | needed   | breathing, emphasis, interruption              |
| `upperChest`                    | optional | not driven yet                                 |
| `leftEye`, `rightEye`           | optional | the model's `lookAt` (bone or expression type) |
| `jaw`                           | optional | up to 4° with mouth opening                    |
| `leftUpperArm`, `rightUpperArm` | optional | fixed, arms lowered from the T-pose            |

## Expressions

| Preset                       | When                                           |
| ---------------------------- | ---------------------------------------------- |
| `aa`, `ih`, `ou`, `ee`, `oh` | visemes while speaking; weight = mouth opening |
| `blink`                      | 0, 0.5 (half) or 1 (shut)                      |
| `happy`                      | smile at rest, greetings, praise, good news    |
| `relaxed`                    | soft eyes: resting, apology, concern           |
| `sad`                        | while apologising                              |
| `surprised`                  | briefly, when cut off                          |

`angry` follows the Angry, Serious and Focused expressions. Gaze goes through `lookAt` (±25° yaw,
±18° pitch).

## Visemes

| Viseme   | Letters (browser voice)      | Portrait patch   |
| -------- | ---------------------------- | ---------------- |
| `closed` | b, m, p, punctuation, pauses | resting portrait |
| `aa`     | a; f, v nearly shut          | ah               |
| `ih`     | i, y; s, z, t, d, n, l       | ee               |
| `ou`     | u, w                         | oh               |
| `ee`     | e                            | ee               |
| `oh`     | o                            | oh               |

Other consonants lean to the next vowel. Letter rules suit English only.

## States

| State         | Entered when                | Motion                                                      |
| ------------- | --------------------------- | ----------------------------------------------------------- |
| `idle`        | nothing is happening        | slow posture changes, wandering glances, blinks, breathing  |
| `listening`   | microphone open             | leans in, tilts, nods                                       |
| `thinking`    | a message is being answered | looks up and away, blinks less                              |
| `speaking`    | voice or recording playing  | lips, jaw, head beat per word, blink between sentences      |
| `interrupted` | STOP or WAIT                | lips shut at once, head lifts back, eyes to the user, 0.9 s |

Moods (`neutral`, `warm`, `sorry`, `concern`, `curious`) colour the states: fuller smile, head
shake for an apology, head tilt for a question, soft eyes for bad news. They come from keywords,
not real understanding.

## Expression controller

The smiley button on her picture lists every expression and movement; each plays on its own and
eases back. The presets are in `src/lib/ceo/avatar/expression.ts`. A preset moves face channels
(faces cut from her portrait, eyelids, brows, cheeks, mouth corners), her head and shoulders, and
where she looks. STOP, WAIT and a new message clear it. Her own reactions (keywords, mood,
occasional idle ones) never replace one picked from the list.

A VRM model receives only `happy`, `sad`, `surprised`, `angry`, blink, gaze and head movement;
winks, brows, cheeks and mouth corners are not mapped to it yet.

## Voice orders

| Order            | Typed or spoken                 | Effect                                       |
| ---------------- | ------------------------------- | -------------------------------------------- |
| STOP             | stop, stop it, be quiet, enough | audio and lips cancelled, rest dropped       |
| WAIT / PAUSE     | wait, pause, hold on            | cancelled, the rest is kept                  |
| CONTINUE         | continue, resume, go on         | carries on from the same word                |
| Talking over her | any speech                      | pauses and listens; silence or noise resumes |

Talking over her needs microphone permission already granted. The first 0.7 s of each sentence
is used to measure echo, then about 0.2 s of speech interrupts.

## For the Rust integration (proposed, not built)

There is no network connection to a Rust engine yet. The seams it would use:

| Rust would send                       | Web side today                                  |
| ------------------------------------- | ----------------------------------------------- |
| audio for a reply (stream or file)    | `speakAudio(mediaElement, words)` in `voice.ts` |
| command `stop` / `pause` / `continue` | `stopAyra()`, `pauseAyra()`, `resumeAyra()`     |
| user started talking                  | `bargeIn()`                                     |
| state, mood, visemes                  | `useAyra.setState(...)`; needs a small adapter  |
| a text reply                          | `speak(text, mood)`                             |

Suggested messages:

```json
{ "type": "state", "state": "thinking", "mood": "concern" }
{ "type": "viseme", "id": "aa", "open": 0.7, "atMs": 1240 }
{ "type": "command", "name": "stop" }
```

A Rust voice engine that reports phoneme timings would give more accurate lips than either the
letter rules or the sound analysis. It should cancel its own queued audio on `stop`.

## Limits

- The browser's voice gives no sound to analyse, so its lips follow the words and their timing.
- The portrait is a flat picture bent by a depth map: small head turns only, three open-mouth
  shapes for speech. Her other faces are still pictures blended in, so brows can look soft
  part-way through a change.
- No hand gestures: the portrait does not show her hands.
- Eyes follow the pointer or a tap, not the user's face through a camera.
