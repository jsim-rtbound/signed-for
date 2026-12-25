# Signed For

A notice is delivered when the reader can sign it back.

Signed For was built for the IRIS 5 Hackathon. It runs in the browser, with no build step and no server of its own. Every language step is done by the Sign-Speak API.

## Why

A building posts a notice and calls it delivered. Nobody checks whether it made sense to the people who live there. Signed For sends the notice in ASL, asks the reader to sign it back in their own way, and tells the sender which facts came through.

The signed notice is tested first. An avatar's signing is generated, so it can lose a fact too. In our runs, "Move your car out of Lot B by 8 a.m." came back from IRIS 5 without the letter B every time. "Move your car out of Lot B before 8 in the morning" kept everything most of the time. Spelling matters too: "9 a.m. to 3 p.m." came back right 4 times out of 4, and "9 am to 3 pm" never did, so the app spells times the first way before they are signed.

## Try it

**Judges:** open the prototype link in the submission form. It ends in `#k=...`. That is a publishable key with a credit cap, made only for judging. The page keeps the key for that tab and takes it out of the address bar.

1. Read the first screen and agree. Nothing is sent to Sign-Speak before that.
2. Press **Fill in an example**, then **Test the signed version**. It takes about half a minute. A step that lost a fact turns red. Change its words and press Enter to test it again. Signing is generated fresh, so other steps can turn red now and then. Press Enter in that step to have it signed again.
3. Press **Open it as the reader**. Without a camera, press **Sample: answer with a mistake**. An avatar signs Tuesday where the notice says Thursday.
4. Press **Sample: right answer**. It uses other words, and the facts still match.
5. Finish the notice and read what the sender gets.

With a camera, press **Sign it back**, sign, then press **Done signing**.

Opened without a key, the page only says what it is and offers a field for your own publishable key. The reader's link carries the notice but no key, so in this version a reader on another device would need one.

## Run it yourself

You need Node 20 or newer and a Sign-Speak **publishable** key (`s8k_pk_...`).

```
npm test        # 19 unit tests, no network
npm start       # serves this folder at http://localhost:8080
```

Then open `http://localhost:8080/#k=YOUR_PUBLISHABLE_KEY`, or paste the key into the field.

The app has no dependencies. `npm start` uses `npx http-server` to serve the files. Any static host will do. `config.js` ships with an empty key on purpose. Secret keys (`s8k_sk_`) are refused by the code.

## How it works

| Step | Code | Sign-Speak API |
|---|---|---|
| Consent comes first. A wrapper around `fetch` rejects every call until the person has agreed. | `lib/gate.js` | none |
| The notice becomes one step per sentence. Days, dates, times, numbers and "do not" are found, and the sender can add key words. | `lib/facts.js` | none |
| Each step is signed by an avatar. | `sign` in `lib/signspeak.js` | `POST /sign/generations` with `slg.3.md` |
| The signed step is read back and held to its own facts before it is sent. | `testStep` in `app.js` | `POST /sign/translations` with `iris.5.view` |
| The reader's answer is uploaded, read, and deleted again. No hint is sent, because a hint could lead the model to "see" the right answer. | `startCamera`, `check` | `POST /files`, `POST /sign/translations`, `DELETE /files/{id}` |
| Plain code compares the facts: the same, different, or not there yet. | `compare` in `lib/facts.js` | none |
| Two misses, or one press of a button, and the step goes to a person. | `nextState` | none |
| "That is not what I signed" gives the try back and reports the reading. | `dispute` | `POST /feedback` |

The two "in ASL" clips on the page (`signs/`) were also made with `POST /sign/generations`. `signs/readback.json` holds the text that was signed and what IRIS 5 read back. Some words were read differently, the company's name above all. The written text on the page is the full version.

## What has been checked

- `npm test` covers the consent gate, the key rules, finding and comparing facts, the two-try limit and the receipt.
- The whole flow was run against the live API in Chrome on a desktop, by script: the sender's test, the sample answers, and the recording path with a video file fed in as the camera. That video showed avatar signing, not a person.

Not checked yet: phones, Safari and Firefox, screen readers, and use by Deaf signers. The last one matters most.

## Privacy

- The words of the notice go to Sign-Speak to be signed. The reader's video goes to Sign-Speak to be read, and Signed For asks Sign-Speak to delete it right after.
- The sender gets a short text: which steps were signed back and which need a person. There is no video in it.
- The notice travels inside the link, after the `#`, so the web host never receives it. Anyone with the link can read it, so leave private details out.
- Sign-Speak's terms let it use what it receives to run and improve its services, including to train its AI. The first screen says so before anything is sent.

## Limits

- It checks facts. It cannot tell whether someone agrees, or is able to follow a step.
- A test that passes shows that the software can read the avatar. It does not prove that the signing is natural. A Deaf reviewer should look at notices that matter.
- A misread sign can look like a missed fact. That is why the reader can say so, gets a second try, and can always ask for a person.
- Signed For is for everyday notices. It is not an interpreter, and it is not for medical, legal, financial or emergency matters.

The signing avatars and the models are Sign-Speak's.
