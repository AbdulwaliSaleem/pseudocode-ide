/* Compiler buddy: a small helper character whose look and voice follow the theme.
   Everything here runs in the browser with simple rules: no AI service is called. */
(function () {
  "use strict";

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ------------------------------------------------------------------ avatars
  // Each avatar is drawn from the theme's own colours. `m` holds the three mouths
  // (happy, sad, neutral); CSS shows the one that matches the buddy's mood.
  const mouths = (y, c, w = 7) => `
    <path class="m m-happy" d="M${32 - w} ${y} Q32 ${y + 6} ${32 + w} ${y}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>
    <path class="m m-sad" d="M${32 - w} ${y + 4} Q32 ${y - 2} ${32 + w} ${y + 4}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>
    <path class="m m-think" d="M${32 - w + 2} ${y + 2} H${32 + w - 2}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
  const eyes = (y, c, dx = 8, r = 3.2) => `<g class="eyes"><circle cx="${32 - dx}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${32 + dx}" cy="${y}" r="${r}" fill="${c}"/></g>`;
  const shine = (y, dx = 8) => `<circle cx="${33 - dx}" cy="${y - 1.2}" r="1" fill="#fff" opacity=".9"/><circle cx="${33 + dx}" cy="${y - 1.2}" r="1" fill="#fff" opacity=".9"/>`;

  const AVATARS = {
    owl: (u) => `
      <path d="M14 20 L18 8 L25 16 Z M50 20 L46 8 L39 16 Z" fill="${u.accent2}"/>
      <ellipse cx="32" cy="35" rx="20" ry="22" fill="${u.accent2}"/>
      <ellipse cx="32" cy="42" rx="12" ry="13" fill="${u.accent}" opacity=".35"/>
      <circle cx="24" cy="29" r="8" fill="#fff"/><circle cx="40" cy="29" r="8" fill="#fff"/>
      ${eyes(29, "#141824", 8, 4)}${shine(29)}
      <path d="M29 37 L35 37 L32 42 Z" fill="#f6b73c"/>
      <g class="m-wrap" transform="translate(0 9)">${mouths(38, u.text, 4)}</g>`,
    sun: (u) => `
      <g class="spin" stroke="${u.accent2}" stroke-width="4" stroke-linecap="round">
        ${Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `<line x1="${32 + Math.cos(a) * 23}" y1="${33 + Math.sin(a) * 23}" x2="${32 + Math.cos(a) * 29}" y2="${33 + Math.sin(a) * 29}"/>`; }).join("")}
      </g>
      <circle cx="32" cy="33" r="18" fill="#ffc93c"/>
      <circle cx="22" cy="38" r="3" fill="#ff8a65" opacity=".55"/><circle cx="42" cy="38" r="3" fill="#ff8a65" opacity=".55"/>
      ${eyes(31, "#3b2a12", 7)}${mouths(37, "#3b2a12", 6)}`,
    rook: (u) => `
      <path d="M16 12 H22 V17 H28 V12 H36 V17 H42 V12 H48 V24 L44 28 V48 L50 54 V58 H14 V54 L20 48 V28 L16 24 Z" fill="#e9e6df"/>
      <path d="M22 30 Q30 36 26 46 M38 18 Q44 26 40 40" stroke="#9c978d" stroke-width="1.1" fill="none" opacity=".8"/>
      <path d="M16 24 H48" stroke="#b8b3a8" stroke-width="1.5"/>
      ${eyes(36, "#2a2a2d", 6.5, 2.8)}${mouths(42, "#2a2a2d", 5)}`,
    knight: (u) => `
      <path d="M32 6 C32 6 40 4 44 10" stroke="${u.accent}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M14 30 Q14 12 32 12 Q50 12 50 30 V46 Q50 56 32 56 Q14 56 14 46 Z" fill="#c9d1d6"/>
      <path d="M14 30 Q14 12 32 12 Q50 12 50 30 V34 H14 Z" fill="#aeb8bf"/>
      <rect x="18" y="26" width="28" height="11" rx="4" fill="#1f2a24"/>
      ${eyes(31.5, u.accent, 7, 2.6)}
      <path d="M32 40 V52" stroke="#9aa5ad" stroke-width="1.5"/>
      <g transform="translate(0 4)">${mouths(42, "#4a565e", 6)}</g>`,
    fox: (u) => `
      <path d="M12 10 L24 22 L14 30 Z M52 10 L40 22 L50 30 Z" fill="#d97a2b"/>
      <path d="M15 14 L21 21 L16 25 Z M49 14 L43 21 L48 25 Z" fill="#3a2214"/>
      <path d="M10 26 Q32 12 54 26 L46 44 Q32 58 18 44 Z" fill="#e58a3a"/>
      <path d="M18 40 Q32 34 46 40 L42 46 Q32 56 22 46 Z" fill="#fbead6"/>
      ${eyes(31, "#2a1a10", 9, 3)}${shine(31, 9)}
      <ellipse cx="32" cy="42" rx="3" ry="2.2" fill="#2a1a10"/>
      <g transform="translate(0 4)">${mouths(42, "#2a1a10", 4)}</g>`,
    octopus: (u) => `
      <g class="wave" fill="${u.accent2}">
        <path d="M14 40 Q8 52 14 58 Q18 50 22 44 Z"/><path d="M24 44 Q20 56 26 60 Q28 52 30 46 Z"/>
        <path d="M34 46 Q36 56 40 60 Q44 54 38 44 Z"/><path d="M42 44 Q48 52 52 58 Q56 50 48 40 Z"/>
      </g>
      <ellipse cx="32" cy="28" rx="20" ry="19" fill="${u.accent2}"/>
      <circle cx="40" cy="16" r="3" fill="#fff" opacity=".25"/>
      ${eyes(29, "#06202e", 8, 3.6)}${shine(29)}${mouths(36, "#06202e", 5)}`,
    robot: (u) => `
      <line x1="32" y1="4" x2="32" y2="12" stroke="${u.accent2}" stroke-width="2.5"/>
      <circle class="blink-light" cx="32" cy="5" r="3.2" fill="${u.accent}"/>
      <rect x="12" y="12" width="40" height="38" rx="9" fill="#1b1530" stroke="${u.accent2}" stroke-width="2.5"/>
      <rect x="18" y="20" width="28" height="13" rx="5" fill="#09060f"/>
      <g class="eyes"><rect x="22" y="24" width="7" height="5" rx="1.5" fill="${u.accent}"/><rect x="35" y="24" width="7" height="5" rx="1.5" fill="${u.accent}"/></g>
      <rect x="8" y="26" width="4" height="10" rx="2" fill="${u.accent2}"/><rect x="52" y="26" width="4" height="10" rx="2" fill="${u.accent2}"/>
      ${mouths(39, u.accent, 7)}`,
    penguin: (u) => `
      <ellipse cx="32" cy="36" rx="20" ry="22" fill="#1f2b3a"/>
      <ellipse cx="32" cy="40" rx="13" ry="16" fill="#f4f8fc"/>
      <path d="M20 28 Q32 18 44 28 Q44 36 32 36 Q20 36 20 28 Z" fill="#f4f8fc"/>
      ${eyes(29, "#1f2b3a", 6.5, 2.8)}${shine(29, 6.5)}
      <path d="M28 33 L36 33 L32 37 Z" fill="#ffad3a"/>
      <path d="M14 18 Q32 4 50 18 L46 22 Q32 12 18 22 Z" fill="${u.accent}"/>
      <circle cx="32" cy="8" r="3.4" fill="${u.accent2}"/>
      <g transform="translate(0 6)">${mouths(36, "#1f2b3a", 4)}</g>`,
    flame: (u) => `
      <path class="flicker" d="M32 4 C40 16 52 22 50 40 C49 52 41 58 32 58 C23 58 15 52 14 40 C13 28 22 24 24 12 C28 18 30 20 32 4 Z" fill="${u.accent}"/>
      <path d="M32 22 C37 30 44 34 43 44 C42 51 37 54 32 54 C27 54 22 51 21 44 C20 36 28 34 32 22 Z" fill="#ffd07a"/>
      ${eyes(40, "#3a1305", 6, 2.6)}${mouths(45, "#3a1305", 4)}`,
    cat: (u) => `
      <path d="M12 12 L24 20 L14 32 Z M52 12 L40 20 L50 32 Z" fill="#fff4f6"/>
      <path d="M15 16 L21 21 L16 27 Z M49 16 L43 21 L48 27 Z" fill="${u.accent}" opacity=".6"/>
      <ellipse cx="32" cy="36" rx="21" ry="19" fill="#fff4f6"/>
      <circle cx="20" cy="42" r="3.4" fill="${u.accent}" opacity=".35"/><circle cx="44" cy="42" r="3.4" fill="${u.accent}" opacity=".35"/>
      ${eyes(34, "#4a2a33", 8, 3)}${shine(34)}
      <path d="M30 40 L34 40 L32 42 Z" fill="${u.accent}"/>
      <path d="M8 38 H17 M8 43 L17 41 M56 38 H47 M56 43 L47 41" stroke="#c9a9b1" stroke-width="1.2"/>
      <g transform="translate(0 3)">${mouths(42, "#4a2a33", 4)}</g>
      <circle cx="46" cy="16" r="4" fill="${u.accent}"/><circle cx="46" cy="16" r="1.6" fill="#fff"/>`,
    ink: (u) => `
      <path d="M32 6 C40 20 50 28 50 40 C50 51 42 58 32 58 C22 58 14 51 14 40 C14 28 24 20 32 6 Z" fill="#2a2a3a"/>
      <circle cx="24" cy="38" r="6" fill="none" stroke="${u.accent2}" stroke-width="2"/><circle cx="40" cy="38" r="6" fill="none" stroke="${u.accent2}" stroke-width="2"/>
      <path d="M30 38 H34" stroke="${u.accent2}" stroke-width="2"/>
      ${eyes(38, "#f3e7c9", 8, 2.3)}
      <path d="M44 12 Q56 2 60 4 Q52 10 48 18 Z" fill="${u.accent}"/>
      <g transform="translate(0 9)">${mouths(39, "#f3e7c9", 4)}</g>`,
    sprout: (u) => `
      <path class="sway" d="M32 26 C30 18 24 12 14 12 C16 22 22 26 32 26 Z M32 24 C34 14 42 8 52 10 C50 20 42 24 32 24 Z" fill="#5fbf7f"/>
      <path d="M32 26 V30" stroke="#3f8f5a" stroke-width="2.5"/>
      <path d="M14 30 H50 L46 58 H18 Z" fill="${u.accent}"/>
      <rect x="12" y="28" width="40" height="7" rx="3" fill="${u.accent2}"/>
      ${eyes(43, "#18382a", 7, 2.8)}${mouths(48, "#18382a", 5)}`,
    bolt: (u) => `
      <path d="M36 2 L12 36 H28 L22 62 L52 24 H35 Z" fill="${u.accent}" stroke="${u.text}" stroke-width="2" stroke-linejoin="round"/>
      ${eyes(30, "#000", 5, 2.6)}
      <g transform="translate(1 0)">${mouths(35, "#000", 3)}</g>`,
  };

  // Avatars for the rare (unlockable) buddies.
  Object.assign(AVATARS, {
    jelly: (u) => `
      <g class="wave" fill="none" stroke="${u.accent2}" stroke-width="2.4" stroke-linecap="round">
        <path d="M20 40 Q16 50 21 60"/><path d="M28 42 Q25 52 29 61"/><path d="M36 42 Q39 52 35 61"/><path d="M44 40 Q48 50 43 60"/>
      </g>
      <path d="M10 36 Q10 10 32 10 Q54 10 54 36 Q32 44 10 36 Z" fill="${u.accent}" opacity=".9"/>
      <path d="M16 24 Q20 15 30 14" stroke="#fff" stroke-width="2.4" fill="none" opacity=".6" stroke-linecap="round"/>
      <circle cx="46" cy="8" r="1.6" fill="#fff"/><circle cx="12" cy="14" r="1.2" fill="#fff"/><circle cx="56" cy="22" r="1" fill="#fff"/>
      ${eyes(27, "#04130e", 7, 2.8)}${mouths(32, "#04130e", 4)}`,
    floppy: (u) => `
      <rect x="10" y="8" width="44" height="50" rx="5" fill="#0b2a0b" stroke="${u.accent}" stroke-width="2.4"/>
      <rect x="20" y="8" width="24" height="15" rx="2" fill="${u.accent}" opacity=".85"/><rect x="35" y="11" width="5" height="9" rx="1" fill="#0b2a0b"/>
      <rect x="16" y="32" width="32" height="22" rx="3" fill="#061606" stroke="${u.accent}" stroke-width="1.5"/>
      <g class="eyes"><rect x="22" y="37" width="5" height="6" fill="${u.accent}"/><rect x="37" y="37" width="5" height="6" fill="${u.accent}"/></g>
      ${mouths(47, u.accent, 6)}`,
    dragon: (u) => `
      <path d="M14 22 L8 8 L22 16 Z M50 22 L56 8 L42 16 Z" fill="${u.accent2}"/>
      <path d="M22 9 L26 3 L30 9 L34 3 L38 9 L42 3 L44 12 H20 Z" fill="${u.accent}"/>
      <ellipse cx="32" cy="34" rx="21" ry="20" fill="#2c5d4a"/>
      <ellipse cx="32" cy="44" rx="13" ry="9" fill="#a8d6a0"/>
      <circle cx="27" cy="42" r="1.4" fill="#1f3d31"/><circle cx="37" cy="42" r="1.4" fill="#1f3d31"/>
      <circle cx="23" cy="30" r="5" fill="${u.accent}"/><circle cx="41" cy="30" r="5" fill="${u.accent}"/>
      ${eyes(30, "#1a1306", 9, 2.4)}
      <g transform="translate(0 9)">${mouths(40, "#1f3d31", 5)}</g>`,
  });

  // ------------------------------------------------------------------ personas
  // Each theme gets a character with its own name, way of talking and reactions.
  const P = (o) => o;
  const PERSONAS = {
    midnight: P({ name: "Nyx", kind: "owl", role: "Night owl", style: "wise",
      hello: ["Hoo there. I'm Nyx. I keep watch over your code through the night.", "Evening, coder. Nyx here, wide awake and ready to help."],
      compile: ["Hoo. Something in the code doesn't quite fit together.", "My eyes caught a problem before the code could even start."],
      runtime: ["Hoo. The program started, then stumbled in the dark.", "It ran for a while, then tripped. Let's look closer."],
      fixed: ["Hoo hoo! That's fixed. Well spotted.", "Quiet and clean now. Nicely done."],
      ok: ["It ran smoothly.", "A calm, clean run. I like those."],
      allPass: ["Every test passed. Even an owl is impressed.", "All green under the moonlight. Wise work."],
      somePass: ["Some tests passed. Let's find the ones that slipped away.", "Close. A few tests still need your attention."],
      tip: "A wise move: trace the loop by hand with a small input first.",
      open: "Hoo, ", close: "" }),
    daylight: P({ name: "Sunny", kind: "sun", role: "Morning helper", style: "cheerful",
      hello: ["Good morning! I'm Sunny, and I'm here to brighten your code.", "Hi! Sunny here. Let's make something great today!"],
      compile: ["Oops, a little cloud! The code won't compile yet.", "Uh oh, there's a small mistake hiding in there."],
      runtime: ["Oh! It started but hit a bump along the way.", "Almost! It ran, then hit a snag."],
      fixed: ["Yay, all fixed! The sun's out again!", "Hooray! That error is gone."],
      ok: ["Bright and shiny run!", "Ran perfectly. Lovely!"],
      allPass: ["All tests passed! What a sunny day!", "Every single test is green. Amazing!"],
      somePass: ["Some passed already! Let's get the rest shining too.", "Good progress! Just a few left to fix."],
      tip: "Try a test with zero or a negative number. Tricky inputs find tricky bugs!",
      open: "", close: " ☀" }),
    marble: P({ name: "Castell", kind: "rook", role: "Marble rook", style: "formal",
      hello: ["Greetings. I am Castell, carved from marble and steady as stone.", "Castell, at your service. Let us build something solid."],
      compile: ["A crack in the foundations. The code will not compile.", "The structure is unsound. Something is out of place."],
      runtime: ["The tower stood, then a stone gave way while it ran.", "It began well, but a runtime fault brought it down."],
      fixed: ["Restored to perfect form. Well crafted.", "The crack is sealed. Solid work."],
      ok: ["A clean move. The program stands firm.", "Run complete. Steady and sound."],
      allPass: ["Every test passed. A flawless position.", "All tests passed. Checkmate."],
      somePass: ["Some tests hold. The rest need reinforcing.", "A partial victory. Let us secure the remaining tests."],
      tip: "Plan before you move: write what each variable should hold after each loop.",
      open: "", close: "" }),
    emerald: P({ name: "Sir Ferro", kind: "knight", role: "Tournament knight", style: "noble",
      hello: ["Hail! Sir Ferro rides to your aid.", "Well met, coder. Sir Ferro, sworn protector of clean code."],
      compile: ["Halt! An error blocks the path.", "To arms! The code will not compile."],
      runtime: ["The quest began, but we were ambushed mid-run.", "A runtime foe struck during the journey."],
      fixed: ["Victory! The error is vanquished.", "Huzzah! The path is clear once more."],
      ok: ["A noble run, without a scratch.", "The quest is complete."],
      allPass: ["Every test conquered! A triumph worthy of song.", "All tests passed. The kingdom rejoices."],
      somePass: ["Some battles won. Onward to the rest!", "Not every test has fallen yet. Charge again!"],
      tip: "A wise knight tests the edges: the first item, the last item, and an empty list.",
      open: "", close: "" }),
    walnut: P({ name: "Hazel", kind: "fox", role: "Woodland fox", style: "cozy",
      hello: ["Hey there, I'm Hazel. Grab a warm drink and let's code.", "Hazel the fox here. Cozy spot you've got."],
      compile: ["Hmm, my nose smells a mistake. It won't compile.", "Something's tangled in the code. Let's sniff it out."],
      runtime: ["It trotted along, then tripped over a root.", "Ran for a bit, then got caught in a snare."],
      fixed: ["There we go, all sorted!", "Clever fix. You're a crafty one."],
      ok: ["Nice and tidy run.", "Smooth as polished wood."],
      allPass: ["All tests passed. Time for a well-earned nap.", "Every test passed. Clever work!"],
      somePass: ["A few passed. Let's track down the rest.", "Some tests are still hiding a bug. Let's hunt."],
      tip: "Sneaky trick: OUTPUT a variable inside the loop to watch how it changes.",
      open: "", close: "" }),
    ocean: P({ name: "Inko", kind: "octopus", role: "Deep-sea octopus", style: "bubbly",
      hello: ["Blub! I'm Inko, with eight arms ready to help.", "Hi from the deep! Inko here."],
      compile: ["Blub blub, choppy waters! It won't compile.", "Uh oh, a wave knocked something out of place."],
      runtime: ["We dove in, then hit a reef mid-run!", "It swam for a bit, then got tangled in seaweed."],
      fixed: ["Smooth sailing again! Blub!", "Fixed! Calm seas ahead."],
      ok: ["Swimming along nicely!", "A smooth current. Ran perfectly."],
      allPass: ["All tests passed! Eight arms of applause!", "Every test passed! Blub blub hooray!"],
      somePass: ["Some tests made it to shore. Let's rescue the rest.", "A few tests are still lost at sea."],
      tip: "Bubble of wisdom: an array index starts where you DECLARE it, often at 1.",
      open: "Blub! ", close: "" }),
    neon: P({ name: "BYTE-7", kind: "robot", role: "Synth robot", style: "robotic",
      hello: ["BOOT COMPLETE. BYTE-7 ONLINE. READY TO ASSIST.", "SYSTEMS NOMINAL. I AM BYTE-7."],
      compile: ["ERROR DETECTED. COMPILATION ABORTED.", "WARNING: CODE DOES NOT PARSE."],
      runtime: ["RUNTIME FAULT. EXECUTION HALTED.", "ALERT: PROGRAM CRASHED DURING EXECUTION."],
      fixed: ["ERROR CLEARED. EFFICIENCY RESTORED.", "BUG ELIMINATED. EXCELLENT."],
      ok: ["EXECUTION SUCCESSFUL.", "RUN COMPLETE. ZERO ERRORS."],
      allPass: ["ALL TESTS PASSED. 100% ACCURACY.", "TEST SUITE: GREEN. MISSION COMPLETE."],
      somePass: ["PARTIAL SUCCESS. RECALIBRATING.", "SOME TESTS FAILED. ANALYSIS REQUIRED."],
      tip: "OPTIMISATION TIP: USE A FOR LOOP WHEN THE NUMBER OF REPEATS IS KNOWN.",
      open: "", close: " [BEEP]", shout: true }),
    glacier: P({ name: "Pip", kind: "penguin", role: "Chill penguin", style: "chill",
      hello: ["Yo, I'm Pip. Stay cool, we got this.", "Pip here. Nice and chill, no stress."],
      compile: ["Brr, slippery ice. The code won't compile.", "Whoa, slipped on something. Compile error."],
      runtime: ["It was sliding along, then wiped out.", "Ran for a bit, then hit thin ice."],
      fixed: ["Ice cold fix. Nice.", "Smooth. That's sorted."],
      ok: ["Cool run.", "Smooth slide, no bumps."],
      allPass: ["All tests passed. Ice cold.", "Every test passed. Chillest code around."],
      somePass: ["Some passed. Chill, we'll get the rest.", "Almost there. Keep it cool."],
      tip: "Chill tip: give variables clear names like TotalMarks, not T.",
      open: "", close: "" }),
    ember: P({ name: "Cinder", kind: "flame", role: "Fire sprite", style: "fiery",
      hello: ["I'm Cinder! Let's set this code on fire. The good kind!", "Cinder here, burning bright and ready."],
      compile: ["Sizzle! It won't compile.", "Ouch, that one burns. Compile error!"],
      runtime: ["It blazed along, then fizzled out!", "Flare-up! The program crashed mid-run."],
      fixed: ["YES! Burned that bug to ash!", "Fixed! Now we're on fire!"],
      ok: ["Blazing fast run!", "Hot and clean!"],
      allPass: ["ALL tests passed! You're on fire!", "Every test passed. Absolutely blazing!"],
      somePass: ["Some passed. Let's fan those flames!", "Getting warmer! A few more to fix."],
      tip: "Hot tip: set your total to 0 before the loop, not inside it.",
      open: "", close: " 🔥" }),
    sakura: P({ name: "Mochi", kind: "cat", role: "Blossom cat", style: "gentle",
      hello: ["Hello, I'm Mochi. Let's take this one step at a time.", "Mochi here. Petals are falling, and we're coding."],
      compile: ["Oh dear, a small mistake. That's okay, it happens.", "Hmm, it won't compile yet. Let's look gently."],
      runtime: ["It started nicely, then stumbled. No worries.", "A little hiccup while it ran. We'll find it."],
      fixed: ["You fixed it. I knew you could.", "All better now. Lovely work."],
      ok: ["A gentle, clean run.", "That ran beautifully."],
      allPass: ["Every test passed. I'm so proud of you.", "All tests passed. Purr-fect."],
      somePass: ["Some passed already. You're getting there.", "A few left. Take a breath, then try again."],
      tip: "Gentle tip: read the question again and underline every input and output.",
      open: "", close: "" }),
    parchment: P({ name: "Quill", kind: "ink", role: "Ink scholar", style: "scholarly",
      hello: ["Good day. Quill, scholar of the written algorithm.", "Ah, a fresh page. Quill at your disposal."],
      compile: ["A blot on the manuscript. It shall not compile.", "Most irregular. The syntax is amiss."],
      runtime: ["The tale began, but the ink ran dry mid-chapter.", "An error arose during the reading of the program."],
      fixed: ["Splendid. The page is clean once more.", "Corrected with a steady hand. Bravo."],
      ok: ["A well-written run.", "Executed as eloquently as it was written."],
      allPass: ["Every test passed. A distinction, I'd say.", "All tests passed. Worthy of the archives."],
      somePass: ["A promising draft. Some tests require revision.", "Partially correct. Let us revise the rest."],
      tip: "A scholar's note: a trace table reveals what the mind overlooks.",
      open: "", close: "" }),
    mint: P({ name: "Sprig", kind: "sprout", role: "Little sprout", style: "growing",
      hello: ["Hi, I'm Sprig! Every bug fixed helps you grow.", "Sprig here, sprouting good ideas."],
      compile: ["A weed in the garden. It won't compile.", "Something's not growing right. Compile error."],
      runtime: ["It started growing, then wilted mid-run.", "A runtime hiccup. Needs a little water."],
      fixed: ["Fixed! You just grew a little.", "Blooming nicely now!"],
      ok: ["Healthy run!", "Fresh and clean."],
      allPass: ["All tests passed! Full bloom!", "Every test passed. Look at you grow!"],
      somePass: ["Some tests sprouted. Keep watering the rest.", "Growing! A few more to go."],
      tip: "Fresh tip: small steps. Get one part working before writing the next.",
      open: "", close: " 🌱" }),
    aurora: P({ name: "Lumi", kind: "jelly", role: "Aurora jellyfish (rare)", style: "dreamy",
      hello: ["Oh, hello. I'm Lumi. You unlocked the northern lights!", "Lumi here, glowing softly. Let's code under the aurora."],
      compile: ["The lights flickered. It won't compile.", "A little cloud crossed the sky: compile error."],
      runtime: ["It shimmered for a while, then faded mid-run.", "The glow broke while it ran. Let's look."],
      fixed: ["The sky is clear again. Beautiful.", "Glowing! That's fixed."],
      ok: ["A shimmering run.", "Clean, bright, lovely."],
      allPass: ["Every test passed. The whole sky is lighting up!", "All green, like the aurora itself."],
      somePass: ["Some lights are on. Let's light up the rest.", "Nearly there. A few tests are still dark."],
      tip: "Quiet tip: test the smallest and largest values your program should accept.",
      open: "", close: " ✨" }),
    terminal: P({ name: "Floppy", kind: "floppy", role: "Retro disk (rare)", style: "retro",
      hello: ["> HELLO USER. FLOPPY.EXE LOADED. 1.44 MB OF HELP READY.", "> FLOPPY ONLINE. INSERT CODE TO CONTINUE."],
      compile: ["> SYNTAX ERROR. ABORT, RETRY, FIX?", "> CANNOT READ CODE. COMPILE FAILED."],
      runtime: ["> GENERAL FAILURE WHILE RUNNING.", "> RUNTIME ERROR. DISK SPINNING DOWN."],
      fixed: ["> ERROR FIXED. DISK OK.", "> ALL SECTORS GOOD."],
      ok: ["> RUN COMPLETE.", "> 0 ERRORS. READY."],
      allPass: ["> ALL TESTS PASSED. HIGH SCORE!", "> TEST SUITE: OK."],
      somePass: ["> SOME TESTS FAILED. RETRY?", "> PARTIAL READ. CHECK THE FAILED TESTS."],
      tip: "> TIP: USE THE DEBUGGER TO WATCH EACH VARIABLE CHANGE.",
      open: "", close: "", shout: true }),
    gold: P({ name: "Aurum", kind: "dragon", role: "Golden dragon (rare)", style: "regal",
      hello: ["I am Aurum, keeper of the golden hoard. Few coders ever meet me.", "Aurum awakens. Only top scorers find my lair."],
      compile: ["Hmph. Even dragons see errors. It won't compile.", "A crack in the treasure chest: compile error."],
      runtime: ["The flame went out mid-run.", "Something stumbled in the hoard while it ran."],
      fixed: ["Splendid. Another jewel for the hoard.", "Fixed. Worthy of gold."],
      ok: ["A golden run.", "Flawless, as expected of you."],
      allPass: ["Every test passed. Pure gold.", "All tests passed. The hoard grows."],
      somePass: ["Some gold, some rust. Polish the rest.", "Not all tests shine yet."],
      tip: "A dragon's advice: read the question twice, then plan before you write.",
      open: "", close: "" }),
    contrast: P({ name: "Volt", kind: "bolt", role: "Straight talker", style: "direct",
      hello: ["Volt. Fast answers. Let's go.", "Volt here. Short and clear."],
      compile: ["Compile error.", "Doesn't compile."],
      runtime: ["Runtime error.", "Crashed while running."],
      fixed: ["Fixed.", "Error gone. Good."],
      ok: ["Ran fine.", "OK."],
      allPass: ["All tests pass.", "100%."],
      somePass: ["Some tests fail.", "Not all passing."],
      tip: "Test boundaries: smallest, largest, just outside.",
      open: "", close: "" }),
  };

  // ------------------------------------------------------------------ knowledge
  const TOPICS = [
    { k: ["declare", "variable", "data type", "integer", "string", "real", "boolean", "char"], a: "Declare a variable with its name and type before you use it:\n```\nDECLARE Total : INTEGER\nDECLARE Name : STRING\n```\nThe types are INTEGER, REAL, CHAR, STRING and BOOLEAN." },
    { k: ["constant"], a: "A constant is a value that never changes while the program runs:\n```\nCONSTANT Pi ← 3.142\n```" },
    { k: ["assign", "arrow", "←", "<-", "equals"], a: "Use the arrow ← to store a value. Type `<-` and it turns into ←.\n```\nTotal ← Total + Mark\n```\nA single `=` is for comparing, like `IF Mark = 100`." },
    { k: ["input", "read value", "ask user"], a: "INPUT reads the next line from the Input box into a variable:\n```\nOUTPUT \"Enter your age\"\nINPUT Age\n```" },
    { k: ["output", "print", "display", "show"], a: "OUTPUT shows values. Separate several with commas:\n```\nOUTPUT \"Total is \", Total\n```" },
    { k: ["if", "else", "selection", "condition"], a: "IF picks one of two paths:\n```\nIF Mark >= 50\n  THEN\n    OUTPUT \"Pass\"\n  ELSE\n    OUTPUT \"Fail\"\nENDIF\n```\nEvery IF needs an ENDIF." },
    { k: ["case"], a: "CASE picks from many values:\n```\nCASE OF Choice\n    1 : OUTPUT \"Add\"\n    2 : OUTPUT \"Delete\"\n    OTHERWISE : OUTPUT \"Invalid\"\nENDCASE\n```" },
    { k: ["for", "count controlled", "count-controlled", "next", "step"], a: "Use FOR when you know how many times to repeat:\n```\nFOR Count ← 1 TO 10\n    OUTPUT Count\nNEXT Count\n```\nAdd `STEP -1` to count down." },
    { k: ["while", "pre-condition", "precondition"], a: "WHILE checks the condition first, so the body might run zero times:\n```\nWHILE Number <> 0 DO\n    INPUT Number\nENDWHILE\n```" },
    { k: ["repeat", "until", "post-condition", "postcondition"], a: "REPEAT always runs at least once and stops when the condition becomes TRUE:\n```\nREPEAT\n    INPUT Number\nUNTIL Number > 0\n```" },
    { k: ["loop", "iteration", "difference between loops", "which loop"], a: "Three loops:\n• **FOR** when the number of repeats is known.\n• **WHILE** when it might run zero times (condition checked first).\n• **REPEAT … UNTIL** when it must run at least once (condition checked last)." },
    { k: ["array", "list", "index"], a: "Declare an array with its bounds, then use an index in square brackets:\n```\nDECLARE Marks : ARRAY[1:30] OF INTEGER\nMarks[1] ← 75\n```\nA 2D array: `ARRAY[1:5, 1:3] OF STRING`, used like `Grid[2, 3]`." },
    { k: ["procedure", "call"], a: "A procedure is a named block you CALL:\n```\nPROCEDURE Greet(Name : STRING)\n    OUTPUT \"Hello \", Name\nENDPROCEDURE\n\nCALL Greet(\"Ada\")\n```" },
    { k: ["function", "return"], a: "A function hands back a value with RETURN:\n```\nFUNCTION Square(N : INTEGER) RETURNS INTEGER\n    RETURN N * N\nENDFUNCTION\n\nOUTPUT Square(4)\n```" },
    { k: ["file", "openfile", "readfile", "writefile", "closefile"], a: "File handling:\n```\nOPENFILE \"Data.txt\" FOR READ\nREADFILE \"Data.txt\", Line\nCLOSEFILE \"Data.txt\"\n```\nUse FOR WRITE or FOR APPEND to write with WRITEFILE. Files live in the Files tab." },
    { k: ["total", "totalling", "sum", "add up"], a: "Totalling: start at 0 before the loop, then add inside it:\n```\nTotal ← 0\nFOR I ← 1 TO 10\n    INPUT Mark\n    Total ← Total + Mark\nNEXT I\n```" },
    { k: ["count", "counting"], a: "Counting: start at 0, add 1 each time something matches:\n```\nCount ← 0\nIF Mark >= 50\n  THEN\n    Count ← Count + 1\nENDIF\n```" },
    { k: ["average", "mean"], a: "Average = total ÷ how many:\n```\nAverage ← Total / NumberOfItems\n```\nUse ROUND(Average, 2) to tidy the decimals." },
    { k: ["maximum", "max", "minimum", "min", "largest", "smallest", "highest", "lowest"], a: "Max and min: start with the first value (or an extreme), then compare:\n```\nMax ← Marks[1]\nFOR I ← 2 TO 30\n    IF Marks[I] > Max\n      THEN\n        Max ← Marks[I]\n    ENDIF\nNEXT I\n```" },
    { k: ["search", "linear search", "find"], a: "Linear search checks each item in turn:\n```\nFound ← FALSE\nI ← 1\nWHILE I <= 10 AND NOT Found DO\n    IF Names[I] = Target\n      THEN\n        Found ← TRUE\n    ENDIF\n    I ← I + 1\nENDWHILE\n```" },
    { k: ["sort", "bubble"], a: "Bubble sort swaps neighbours until nothing moves:\n```\nREPEAT\n    Swapped ← FALSE\n    FOR I ← 1 TO N - 1\n        IF A[I] > A[I + 1]\n          THEN\n            Temp ← A[I]\n            A[I] ← A[I + 1]\n            A[I + 1] ← Temp\n            Swapped ← TRUE\n        ENDIF\n    NEXT I\nUNTIL NOT Swapped\n```" },
    { k: ["validation", "validate", "range check", "presence check", "length check", "type check"], a: "Validation keeps asking until the input is acceptable:\n```\nREPEAT\n    INPUT Mark\nUNTIL Mark >= 0 AND Mark <= 100\n```\nThat's a range check. Length checks use LENGTH(), type checks can use IS_NUM()." },
    { k: ["div", "mod", "remainder", "integer division"], a: "DIV gives the whole-number part, MOD gives the remainder:\n```\n17 DIV 5   // 3\n17 MOD 5   // 2\n```\n`N MOD 2 = 0` checks if N is even." },
    { k: ["random", "dice"], a: "RANDOM() returns a number from 0 up to 1:\n```\nDice ← INT(RANDOM() * 6) + 1\n```" },
    { k: ["concatenate", "join", "&"], a: "Join strings with &:\n```\nFullName ← First & \" \" & Last\n```" },
    { k: ["test", "tests", "test case"], a: "Open the **Tests** tab. Press **Generate** to make tests from your code, check each expected output, then **Run tests** to see which pass." },
    { k: ["theme", "texture", "colour", "color"], a: "Open the palette button in the top bar to pick a theme. I change with it!" },
    { k: ["shortcut", "keyboard", "run"], a: "Shortcuts: **Ctrl+Enter** runs, **Ctrl+Shift+V** previews a Markdown tab, **Ctrl+/** comments a line." },
  ];

  // Friendlier explanations for the errors students meet most.
  const ERROR_HELP = [
    { re: /not (been )?declared|undeclared|unknown variable|is not defined/i, a: "A variable is used before it's declared. Add a `DECLARE Name : TYPE` line near the top, or check the spelling matches exactly." },
    { re: /expected ENDIF|missing ENDIF|IF.*without.*ENDIF/i, a: "An IF is missing its ENDIF. Every IF block must be closed." },
    { re: /expected ENDWHILE|missing ENDWHILE/i, a: "A WHILE loop is missing its ENDWHILE." },
    { re: /expected NEXT|missing NEXT/i, a: "A FOR loop needs a matching `NEXT Variable` at the end." },
    { re: /expected UNTIL|missing UNTIL/i, a: "A REPEAT loop must end with `UNTIL condition`." },
    { re: /ENDCASE/i, a: "A CASE OF block must end with ENDCASE." },
    { re: /expected THEN|missing THEN/i, a: "IF needs THEN after the condition (it can go on the next line)." },
    { re: /type mismatch|cannot (assign|store)|expected (an? )?(INTEGER|REAL|STRING|BOOLEAN|CHAR)/i, a: "The value doesn't match the variable's type. For example, putting text in an INTEGER. Check the DECLARE line and what you assign." },
    { re: /out of (range|bounds)|index/i, a: "An array index went outside the bounds you declared. If you wrote ARRAY[1:10], valid indexes are 1 to 10. Check loop start and end values." },
    { re: /divi(de|sion) by zero/i, a: "Something was divided by zero. Check the divisor can never be 0, for example when no items were counted." },
    { re: /no more input|ran out of input|input box/i, a: "The program asked for more INPUT than there are lines in the Input box. Add more lines, one value per line." },
    { re: /infinite|too long|time limit|timed out/i, a: "The program ran for too long, so it's probably stuck in a loop. Make sure the loop's condition can actually change inside the loop." },
    { re: /unexpected|expected/i, a: "The compiler found a word or symbol where it didn't expect one. Look at that line for a typo, a missing keyword, or an extra bracket." },
    { re: /built-in function/i, a: "That name belongs to a built-in function. Rename your variable, or call the function with brackets." },
  ];

  // ------------------------------------------------------------------ state
  let host = null, root, avatarBtn, bubble, panel, log, inputEl, chipsEl;
  let persona = PERSONAS.midnight, themeId = "midnight", ui = null;
  let lastError = null, hadError = false, bubbleTimer = null, idleTimer = null;
  let enabled = true, chatty = true, history = [];
  let ai = false, aiBusy = false;

  // ------------------------------------------------------------------ AI answers
  // When the site has a Gemini key set up (see api/buddy.js), questions go to the AI.
  // Without it, or if the call fails, the buddy answers with its built-in rules.
  async function checkAi() {
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const r = await fetch("/api/buddy", { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      ai = !!(j && j.ai === true);
    } catch { ai = false; }
    if (root) panel.querySelector(".bd-role").textContent = persona.role + (ai ? " · AI" : "");
  }
  async function askAi(question) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 22000);
    try {
      const P = window.Plan;
      const r = await fetch("/api/buddy", {
        method: "POST",
        headers: P ? await P.authHeaders({ "Content-Type": "application/json" }) : { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          question,
          persona: { name: persona.name, role: persona.role, style: persona.style },
          code: host.getCode(),
          error: lastError ? { message: lastError.message, line: lastError.line } : null,
          history: history.slice(-7, -1).map((m) => ({ who: m.who, text: m.text })),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.answer) return { text: j.answer };
      // Free plan limit (402) or not signed in (401): the sheet / sign-in message is shown, then ask again if an ad was watched.
      if ((r.status === 402 || r.status === 401) && P) {
        clearTimeout(timer);
        if (await P.handleApi(r, j)) return askAi(question);
        return { fail: true, limited: true, msg: j.error };
      }
      return { fail: true, busy: r.status === 429, msg: j.error };
    } catch { return { fail: true }; }
    finally { clearTimeout(timer); }
  }
  function showTyping() {
    const el = document.createElement("div");
    el.className = "bd-msg bot bd-typing-row";
    el.innerHTML = `<span class="bd-mini">${avatarSvg()}</span><div class="bd-text bd-typing"><i></i><i></i><i></i></div>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  // Answers with the AI when it is on, otherwise (or on failure) with the rules.
  async function reply(question, fallback) {
    setMood("think");
    if (!ai || aiBusy) {
      setTimeout(() => { const a = fallback(); if (a) { addMsg("bot", a); setMood("happy"); } }, 280);
      return;
    }
    aiBusy = true;
    const typing = showTyping();
    const r = await askAi(question);
    typing.remove();
    aiBusy = false;
    if (r.text) { addMsg("bot", r.text); setMood("happy"); return; }
    const a = fallback();
    addMsg("bot", (r.busy ? voice("I've answered a lot of questions just now, so here's my quick answer:") + "\n"
      : r.limited ? voice("No AI answer this time, so here's my quick built-in answer:") + "\n" : "") + a);
    setMood("happy");
  }

  function voice(text) {
    const lead = persona.open.replace(/[^A-Za-z]/g, "");
    let open = persona.open;
    if (lead && text.startsWith(lead)) open = "";
    // "Hoo, here are…" reads better than "Hoo, Here are…" (but keep "I" and names as they are).
    else if (/,\s$/.test(open) && /^[A-Z][a-z]/.test(text) && !/^(I'|I |Hoo|Blub|[A-Z][a-z]+ [A-Z])/.test(text)) text = text[0].toLowerCase() + text.slice(1);
    const t = open + text + persona.close;
    return persona.shout ? t.split("`").map((x, i) => (i % 2 ? x : x.toUpperCase())).join("`") : t;
  }
  function wrapAnswer(text) {
    // The help itself stays plain so it is easy to read; only the opening line is in character.
    const openers = {
      wise: ["Hoo, here's what I know:", "Let me share some night-time wisdom:"],
      cheerful: ["Ooh, great question!", "Happy to help!"],
      formal: ["Allow me to explain.", "A sound question. Observe:"],
      noble: ["A worthy question, coder!", "Hear this:"],
      cozy: ["Ah, I know this one.", "Here's the trick:"],
      bubbly: ["Blub! I know this!", "Ooh, let me splash some help your way:"],
      robotic: ["QUERY RECEIVED. RESPONSE:", "RETRIEVING DATA…"],
      chill: ["Easy one:", "No stress, here's how:"],
      fiery: ["Ooh, let's go!", "Hot answer coming up:"],
      gentle: ["Of course. Here's how it works:", "Let's look together:"],
      scholarly: ["An excellent enquiry.", "From the archives:"],
      growing: ["Let's grow this idea:", "Here's a seed of knowledge:"],
      direct: ["Answer:", "Here:"],
      dreamy: ["Oh, a lovely question.", "Let it glow:"],
      retro: ["> QUERY RECEIVED.", "> LOADING ANSWER…"],
      regal: ["A worthy question.", "Listen well:"],
    };
    return pick(openers[persona.style] || ["Here you go:"]) + "\n" + text;
  }

  // ------------------------------------------------------------------ rendering
  function md(text) {
    const parts = String(text).split(/```\n?/);
    return parts.map((p, i) => {
      if (i % 2) {
        const code = p.replace(/\n$/, "");
        return `<div class="bd-code"><pre>${esc(code)}</pre><button class="bd-insert" data-code="${esc(code)}" title="Insert into the editor">Insert</button></div>`;
      }
      return esc(p).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
    }).join("");
  }
  function avatarSvg(cls) {
    const draw = AVATARS[persona.kind] || AVATARS.owl;
    return `<svg class="bd-svg ${cls || ""}" viewBox="0 0 64 64" aria-hidden="true">${draw(ui)}</svg>`;
  }
  function setMood(m) {
    root.dataset.mood = m;
    clearTimeout(setMood.t);
    if (m !== "happy") setMood.t = setTimeout(() => { root.dataset.mood = "happy"; }, 9000);
  }
  function say(text, opts = {}) {
    if (!enabled) return;
    addMsg("bot", text, opts.chips);
    if (!panel.hidden) return;
    if (opts.quiet && !chatty) { avatarBtn.classList.add("has-news"); return; }
    bubble.innerHTML = `<div class="bd-bubble-text">${md(text.split("\n```")[0].split("\n")[0])}</div>` +
      (opts.chips ? `<div class="bd-bubble-chips">${opts.chips.map((c) => `<button data-chip="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</div>` : "");
    bubble.hidden = false;
    requestAnimationFrame(() => bubble.classList.add("show"));
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(hideBubble, opts.chips ? 12000 : 7000);
  }
  function hideBubble() {
    bubble.classList.remove("show");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 200);
  }
  function addMsg(who, text, chips) {
    history.push({ who, text, chips });
    if (history.length > 60) history.shift();
    renderMsg({ who, text, chips });
  }
  function renderMsg(m) {
    const el = document.createElement("div");
    el.className = "bd-msg " + m.who;
    el.innerHTML = (m.who === "bot" ? `<span class="bd-mini">${avatarSvg()}</span>` : "") +
      `<div class="bd-text">${md(m.text)}${m.chips ? `<div class="bd-msg-chips">${m.chips.map((c) => `<button data-chip="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</div>` : ""}</div>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }
  function renderAll() {
    root.style.setProperty("--bd-accent", ui.accent);
    root.style.setProperty("--bd-accent2", ui.accent2);
    avatarBtn.innerHTML = avatarSvg("big") + `<span class="bd-news"></span>`;
    avatarBtn.title = `${persona.name}, your compiler buddy`;
    panel.querySelector(".bd-head-av").innerHTML = avatarSvg();
    panel.querySelector(".bd-name").textContent = persona.name;
    panel.querySelector(".bd-role").textContent = persona.role + (ai ? " · AI" : "");
    log.innerHTML = "";
    history.forEach(renderMsg);
  }

  // ------------------------------------------------------------------ brains
  function explainError(err) {
    if (!err) {
      const probs = (host.getProblems() || []).filter((p) => p.sev === "error");
      if (!probs.length) return voice("No errors right now. Run your code and I'll look at anything that goes wrong.");
      err = { message: probs[0].message, line: probs[0].line, phase: "compile" };
    }
    const help = ERROR_HELP.find((h) => h.re.test(err.message));
    const line = err.line ? host.getLine(err.line) : "";
    let out = (err.line ? `On **line ${err.line}**` : "Here") + ` the compiler says: “${err.message}”`;
    if (line) out += "\n```\n" + line + "\n```";
    out += "\n" + (help ? help.a : "Read that line carefully, and the one just before it. Most errors are a typo, a missing keyword, or a missing closing word like ENDIF.");
    return out;
  }

  function codeHints(code) {
    const hints = [];
    const lines = code.split("\n").map((l) => l.replace(/\/\/.*$/, ""));
    const up = lines.map((l) => l.trim().toUpperCase());
    const count = (re) => up.filter((l) => re.test(l)).length;
    const pairs = [
      ["IF", /^IF\b/, "ENDIF", /^ENDIF\b/], ["WHILE", /^WHILE\b/, "ENDWHILE", /^ENDWHILE\b/],
      ["FOR", /^FOR\b/, "NEXT", /^NEXT\b/], ["REPEAT", /^REPEAT\b/, "UNTIL", /^UNTIL\b/],
      ["CASE OF", /^CASE\s+OF\b/, "ENDCASE", /^ENDCASE\b/], ["PROCEDURE", /^PROCEDURE\b/, "ENDPROCEDURE", /^ENDPROCEDURE\b/],
      ["FUNCTION", /^FUNCTION\b/, "ENDFUNCTION", /^ENDFUNCTION\b/],
    ];
    for (const [a, ra, b, rb] of pairs) {
      const na = count(ra), nb = count(rb);
      if (na > nb) hints.push(`There ${na - nb === 1 ? "is" : "are"} ${na - nb} **${a}** without a matching **${b}**.`);
      else if (nb > na) hints.push(`There ${nb - na === 1 ? "is" : "are"} ${nb - na} extra **${b}** without a matching **${a}**.`);
    }
    up.forEach((l, i) => {
      if (/^[A-Z_][A-Z0-9_]*(\[[^\]]*\])?\s*=[^=]/.test(l) && !/^(IF|WHILE|UNTIL|CASE|OUTPUT|RETURN)\b/.test(l))
        hints.push(`Line ${i + 1} uses \`=\` to store a value. Use the arrow \`←\` (type \`<-\`) instead.`);
    });
    // Totals or counters updated in a loop but never given a starting value.
    const seen = new Set();
    lines.forEach((l, i) => {
      const m = l.match(/^\s*([A-Za-z_]\w*)\s*(?:←|<-)\s*\1\s*[+\-*]/);
      if (!m || seen.has(m[1].toLowerCase())) return;
      seen.add(m[1].toLowerCase());
      const re = new RegExp("^\\s*" + m[1] + "\\s*(?:←|<-)(?!\\s*" + m[1] + "\\b)", "i");
      const init = lines.slice(0, i).some((x) => re.test(x));
      if (!init) hints.push(`\`${m[1]}\` is updated on line ${i + 1} but never given a starting value. Set it (often to 0) before the loop.`);
    });
    // WHILE loops whose condition variables never change inside the loop.
    up.forEach((l, i) => {
      const m = l.match(/^WHILE\s+(.*?)\s+DO\b/);
      if (!m) return;
      const vars = (m[1].match(/[A-Z_][A-Z0-9_]*/g) || []).filter((v) => !["AND", "OR", "NOT", "TRUE", "FALSE", "MOD", "DIV"].includes(v));
      let depth = 0, j = i + 1, changed = false;
      for (; j < up.length; j++) {
        if (/^WHILE\b/.test(up[j])) depth++;
        if (/^ENDWHILE\b/.test(up[j])) { if (!depth) break; depth--; }
        if (vars.some((v) => new RegExp("^" + v + "\\b\\s*(\\[.*\\])?\\s*(←|<-)").test(up[j]) || new RegExp("^(INPUT|READFILE)\\b.*\\b" + v + "\\b").test(up[j]))) changed = true;
      }
      if (vars.length && !changed) hints.push(`The WHILE loop on line ${i + 1} never changes ${vars.map((v) => "`" + v + "`").join(" or ")}, so it may never stop.`);
    });
    if (code.trim() && !up.some((l) => /^OUTPUT\b|^WRITEFILE\b|^RETURN\b/.test(l))) hints.push("The program never uses OUTPUT, so it won't show any result.");
    return hints;
  }

  function hint() {
    const code = host.getCode();
    if (!code.trim()) return voice("The editor is empty. Start with DECLARE lines for your variables, then INPUT, then the processing, then OUTPUT.");
    const errs = (host.getProblems() || []).filter((p) => p.sev === "error");
    if (errs.length) return explainError({ message: errs[0].message, line: errs[0].line });
    const hints = codeHints(code);
    if (hints.length) return voice(hints[0]) + (hints.length > 1 ? `\n(${hints.length - 1} more thing${hints.length > 2 ? "s" : ""} to look at. Press **Check my code** for the full list.)` : "");
    if (lastError) return explainError(lastError);
    return voice(persona.tip);
  }

  function checkCode() {
    const code = host.getCode();
    if (!code.trim()) return voice("Nothing to check yet. Write some code first.");
    const probs = host.getProblems() || [];
    const errs = probs.filter((p) => p.sev === "error"), warns = probs.filter((p) => p.sev === "warning");
    const hints = codeHints(code);
    const items = [
      ...errs.slice(0, 4).map((p) => `❌ Line ${p.line}: ${p.message}`),
      ...warns.slice(0, 3).map((p) => `⚠️ Line ${p.line}: ${p.message}`),
      ...hints.slice(0, 5).map((h) => "💡 " + h),
    ];
    if (!items.length) {
      setMood("happy");
      return { text: voice("I can't see any problems. Next step: run it on some tests."), chips: [{ id: "tests", label: host.hasTests() ? "Run tests" : "Generate tests" }] };
    }
    setMood(errs.length ? "sad" : "think");
    return voice(`I found ${items.length} thing${items.length > 1 ? "s" : ""}:`) + "\n" + items.join("\n");
  }

  function answer(q) {
    const s = q.toLowerCase().trim();
    if (!s) return null;
    if (/^(hi|hello|hey|yo|salam|assalam)/.test(s)) return voice(pick(persona.hello));
    if (/who are you|your name/.test(s)) return voice(`I'm ${persona.name}, the ${persona.role.toLowerCase()}. I change with the theme, so try another one to meet my friends.`);
    if (isPaperQuery(s)) return pastPapers(q);
    if (/practi[cs]e|exam question|question to try/.test(s)) return voice("Press **Practice question** below for a new exam-style question, or **Use my question** to load one you have.");
    if (/thank/.test(s)) return voice(pick(["Any time!", "Happy to help.", "You're welcome."]));
    if (/error|wrong|broken|not work|doesn'?t work|fix/.test(s)) return explainError(lastError);
    if (/hint|stuck|help me|what next|idea/.test(s)) return hint();
    if (/check/.test(s)) { const r = checkCode(); return typeof r === "string" ? r : r.text; }

    // Built-in functions by name.
    const B = (host.E && host.E.BUILTINS) || {};
    for (const name of Object.keys(B)) {
      if (new RegExp("\\b" + name.toLowerCase() + "\\b").test(s) && name.length > 2) {
        const f = B[name];
        return wrapAnswer(`**${name}(${f.params.join(", ")})** returns ${f.ret}. ${f.doc}\n\`\`\`\n${f.ex}\n\`\`\``);
      }
    }
    // Topics: score by how many keywords appear.
    let best = null, score = 0;
    for (const t of TOPICS) {
      let n = 0;
      for (const k of t.k) if (new RegExp("(^|\\W)" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(\\W|$)").test(s)) n += k.length;
      if (n > score) { score = n; best = t; }
    }
    if (best) return wrapAnswer(best.a);
    // Syntax guide entries from the reference panel.
    const ref = window.PSEUDO_REFERENCE || [];
    for (const sec of ref) for (const it of sec.items) {
      const words = it.label.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
      if (words.some((w) => s.includes(w))) return wrapAnswer(`**${it.label}**\n\`\`\`\n${it.code}\n\`\`\``);
    }
    return voice("I'm not sure about that one yet. Try asking about loops, arrays, IF, CASE, procedures, files, or a built-in like SUBSTRING. Or press **Give me a hint**.");
  }

  let examOn = false;
  const examBlock = () => say(voice(pick(["It's exam time, so no help from me until you submit. You've got this!", "No hints during the exam. Trust yourself, and submit when you're ready."])));
  function handleChip(id) {
    if (id === "themes") { if (host.openThemes) host.openThemes(); return; }
    if (examOn && id !== "papers" && id !== "line" && id !== "tests") { examBlock(); return; }
    if (id === "explain") {
      addMsg("user", "Explain my error");
      const hasErr = lastError || (host.getProblems() || []).some((p) => p.sev === "error");
      if (ai && hasErr) reply("Explain my error in simple words, and how I can fix it.", () => explainError(lastError));
      else { setMood("think"); say(explainError(lastError)); }
    }
    else if (id === "hint") {
      addMsg("user", "Give me a hint");
      if (ai && host.getCode().trim()) reply("Give me one helpful hint about my code: the most important thing that's wrong or what to do next. Don't write the full solution.", hint);
      else { setMood("think"); say(hint()); }
    }
    else if (id === "check") {
      addMsg("user", "Check my code");
      const r = checkCode();
      if (typeof r === "string") say(r); else say(r.text, { chips: r.chips });
    }
    else if (id === "howto") { addMsg("user", "How do I…"); say(voice("Ask me about anything, for example:\n• how do I use a FOR loop\n• what does MOD do\n• how to find the largest value in an array")); inputEl.focus(); }
    else if (id === "papers") { addMsg("user", "Past papers"); say(pastPapers("past papers")); }
    else if (id === "practice") { addMsg("user", "Practice question"); practiceForm(); }
    else if (id === "convert") { addMsg("user", "Use my question"); convertForm(); }
    else if (id === "mark") markMine(false);
    else if (id === "solution") {
      if (!lastTask || !lastTask.solution) return;
      addMsg("user", "Show model answer");
      say(voice("Here it is. Try it yourself first if you haven't! It's open in a new tab."));
      host.openSolution(lastTask);
    }
    else if (id === "tests") { host.hasTests() ? host.runTests() : host.generateTests(); }
    else if (id === "line" && lastError && lastError.line) host.revealLine(lastError.line);
  }


  // ------------------------------------------------------------------ past papers
  // Links only: the papers stay on PapaCambridge and Cambridge's own site.
  const PAPA = "https://pastpapers.papacambridge.com/papers/caie/";
  const PAPER_SUBJECTS = {
    "2210": { name: "O Level Computer Science 2210", slug: "o-level-computer-science-2210",
      official: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-o-level-computer-science-2210/",
      sessions: ["2026-may-june", "2025-oct-nov", "2025-may-june", "computer-science-22102024-oct-nov", "2024-may-june", "2023-oct-nov", "2023-may-june", "2022-oct-nov", "2022-may-june", "2021-oct-nov", "2021-may-june", "2020-oct-nov", "may-june-2020", "2019-oct-nov", "2019-may-june", "2018-oct-nov", "2018-may-june", "2017-nov", "2017-jun", "2016-nov", "2016-jun", "2015-nov", "2015-jun"] },
    "0478": { name: "IGCSE Computer Science 0478", slug: "igcse-computer-science-0478",
      official: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-computer-science-0478/",
      sessions: ["2026-may-june", "2026-march", "2025-oct-nov", "2025-may-june", "2025-march", "2024-oct-nov", "2024-may-june", "2024-march", "2023-oct-nov", "2023-may-june", "2023-march", "2022-oct-nov", "2022-may-june", "2022-march", "2021-oct-nov", "2021-may-june", "2021-march", "2020-oct-nov", "may-june-2020", "2020-march", "2019-oct-nov", "2019-may-june", "2019-march", "2018-oct-nov", "2018-may-june", "2018-march", "2017-nov", "2017-jun", "2017-mar", "2016-nov", "2016-jun", "2015-oct-nov", "2015-jun"] },
  };
  function sessionInfo(slug) {
    const year = (slug.match(/20\d\d/) || [""])[0];
    const kind = /oct|nov/.test(slug) ? "nov" : /mar/.test(slug) ? "mar" : "jun";
    const label = { nov: "Oct/Nov", mar: "Feb/March", jun: "May/June" }[kind];
    return { year, kind, label: `${year} ${label}` };
  }
  const isPaperQuery = (s) => /past ?papers?|papa ?cambridge|exam papers?|mark ?schemes?|\bqp\b|\bms\b.*20\d\d|specimen/i.test(s);
  function pastPapers(q) {
    const s = q.toLowerCase();
    let subs = [];
    if (/0478|igcse/.test(s)) subs.push("0478");
    if (/2210|o ?level/.test(s)) subs.push("2210");
    if (!subs.length) subs = ["2210", "0478"];
    const year = (s.match(/20\d\d/) || [null])[0];
    const kind = /oct|nov|winter/.test(s) ? "nov" : /march|feb|\bmar\b/.test(s) ? "mar" : /may|june|summer|\bmj\b|m\/j/.test(s) ? "jun" : null;
    const out = [voice(pick(["Here are past papers to practise with.", "Past papers, coming right up."]))];
    for (const id of subs) {
      const sub = PAPER_SUBJECTS[id];
      let list = sub.sessions.map((slug) => Object.assign({ slug }, sessionInfo(slug)));
      if (year) list = list.filter((x) => x.year === year);
      if (kind) list = list.filter((x) => x.kind === kind);
      const filtered = !!(year || kind);
      if (!filtered) list = list.slice(0, 4);
      let block = `**${sub.name}**`;
      if (list.length) block += "\n" + list.map((x) => `• [${x.label}](${PAPA}${sub.slug}-${x.slug})`).join("\n");
      else block += `\nI don't have a link for that session. Try the full list below.`;
      block += `\n• [All years](${PAPA}${sub.slug}) · [By topic](${PAPA}${sub.slug}-topical-past-papers) · [Cambridge site](${sub.official})`;
      out.push(block);
    }
    out.push("Pseudocode questions are in **Paper 2**. Files ending **qp** are question papers and **ms** are mark schemes. Want to practise in here? Press **Practice question**, or **Use my question** to load a question you have.");
    return out.join("\n\n");
  }

  // ------------------------------------------------------------------ practice questions (AI)
  const PRACTICE_TOPICS = [
    ["mixed", "Mixed scenario (Paper 2 style)"], ["totalling", "Totalling and counting"], ["maxmin", "Max, min and average"],
    ["validation", "Validation"], ["arrays", "1D arrays"], ["arrays2d", "2D arrays"], ["strings", "String handling"],
    ["search", "Linear search"], ["sort", "Bubble sort"], ["selection", "IF and CASE"], ["loops", "Loops"],
    ["subroutines", "Procedures and functions"], ["files", "File handling"],
  ];
  let lastTask = (() => { try { return JSON.parse(localStorage.getItem("pide.lastTask")) || null; } catch { return null; } })();
  const saveTask = () => { try { localStorage.setItem("pide.lastTask", JSON.stringify(lastTask)); } catch { /* storage full */ } };
  const isMarkQuery = (s) => /\bmark (my|this)\b|mark ?scheme|check (it |my (answer|code) )?against/i.test(s) && !/past ?papers?|papa/i.test(s);
  async function markMine(typed) {
    if (!typed) addMsg("user", "Mark my answer");
    if (!ai) { say(voice("Marking needs the AI switched on for this site.")); return; }
    if (!lastTask) { say(voice("Load a question first: press **Practice question**, or **Use my question** and add its mark scheme. Then write your answer and I'll mark it.")); return; }
    setMood("think");
    const typing = showTyping();
    typing.querySelector(".bd-text").insertAdjacentHTML("beforeend", `<span class="bd-wait">${esc(`Marking your answer to “${lastTask.title}” against the ${lastTask.msOfficial ? "official " : ""}mark scheme…`)}</span>`);
    const r = await host.markPractice(lastTask);
    typing.remove();
    if (!r) return;
    if (r.error) { setMood("think"); say(voice(r.error)); return; }
    const pct = r.outOf ? r.score / r.outOf : 0;
    setMood(pct >= 0.5 ? "happy" : "think");
    if (pct >= 0.85) bounce();
    say(voice(`${pct >= 0.85 ? pick(persona.allPass) : pct >= 0.5 ? pick(["Good effort!", "Nice work, that's a solid answer."]) : pick(persona.somePass)} You got **${r.score} out of ${r.outOf}**. Each marking point is in the new tab, with what to improve.`),
      { chips: [{ id: "mark", label: "Mark it again" }, ...(lastTask.solution ? [{ id: "solution", label: "Show model answer" }] : [])] });
  }
  function formMsg(html) {
    const el = document.createElement("div");
    el.className = "bd-msg bot";
    el.innerHTML = `<span class="bd-mini">${avatarSvg()}</span><div class="bd-text bd-form-card">${html}</div>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function needAi() {
    if (ai) return false;
    say(voice("Practice questions need the AI switched on for this site (a Gemini key in Vercel). Meanwhile, here are past papers:") + "\n\n" + pastPapers("past papers").split("\n\n").slice(1).join("\n\n"));
    return true;
  }
  function practiceForm() {
    if (needAi()) return;
    const el = formMsg(`<div class="bd-fc-title">${esc(voice("Let's make a practice question."))}</div>
      <label>Topic<select class="bd-topic">${PRACTICE_TOPICS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select></label>
      <div class="bd-seg"><label><input type="radio" name="bdsize" value="short" checked> Short (4–6 marks)</label><label><input type="radio" name="bdsize" value="long"> Long (15 marks)</label></div>
      <button class="bd-go">Make the question</button>`);
    el.querySelector(".bd-go").addEventListener("click", async (e) => {
      const topic = el.querySelector(".bd-topic").value;
      const size = el.querySelector("input[name=bdsize]:checked").value;
      e.target.disabled = true;
      el.querySelectorAll("select,input").forEach((x) => { x.disabled = true; });
      addMsg("user", `Practice question: ${PRACTICE_TOPICS.find((t) => t[0] === topic)[1]}, ${size === "long" ? "15 marks" : "short"}`);
      await runTask({ mode: "practice", topic, size }, size === "long" ? "Writing a 15-mark question… this can take up to a minute." : "Writing your question…");
    });
  }
  function convertForm() {
    if (needAi()) return;
    const el = formMsg(`<div class="bd-fc-title">${esc(voice("Paste the question, or add a photo or PDF page of it."))}</div>
      <textarea class="bd-paste" rows="5" maxlength="10000" placeholder="Paste the question text here…"></textarea>
      <label class="bd-file"><input type="file" class="bd-qfile" accept="image/png,image/jpeg,image/webp,application/pdf"><span>Add a photo or PDF (up to 3 MB)</span></label>
      <details class="bd-ms"><summary>Add the mark scheme (optional)</summary>
        <textarea class="bd-ms-text" rows="4" maxlength="10000" placeholder="Paste the mark scheme for this question…"></textarea>
        <label class="bd-file"><input type="file" class="bd-msfile" accept="image/png,image/jpeg,image/webp,application/pdf"><span>Add a photo or PDF of the mark scheme</span></label>
        <small>With the official mark scheme, I mark your answer point by point against it.</small>
      </details>
      <button class="bd-go">Load it</button>`);
    const fileIn = el.querySelector(".bd-qfile"), msIn = el.querySelector(".bd-msfile");
    msIn.addEventListener("change", () => { msIn.nextElementSibling.textContent = msIn.files[0] ? msIn.files[0].name : "Add a photo or PDF of the mark scheme"; });
    fileIn.addEventListener("change", () => { el.querySelector(".bd-file span").textContent = fileIn.files[0] ? fileIn.files[0].name : "Add a photo or PDF (up to 3 MB)"; });
    el.querySelector(".bd-go").addEventListener("click", async (e) => {
      const text = el.querySelector(".bd-paste").value.trim();
      const f = fileIn.files[0];
      if (!text && !f) { el.querySelector(".bd-paste").focus(); return; }
      const mf = msIn.files[0], msText = el.querySelector(".bd-ms-text").value.trim();
      if ((f ? f.size : 0) + (mf ? mf.size : 0) > 3 * 1024 * 1024) { say(voice("The files are over 3 MB together. Try smaller photos or single PDF pages.")); return; }
      const read = (x) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => res(""); r.readAsDataURL(x); });
      const file = f ? { mime: f.type || "application/pdf", data: await read(f) } : null;
      const msFile = mf ? { mime: mf.type || "application/pdf", data: await read(mf) } : null;
      e.target.disabled = true;
      el.querySelectorAll("textarea,input").forEach((x) => { x.disabled = true; });
      addMsg("user", (f ? `Use my question (${f.name})` : "Use my question") + (msFile || msText ? " with its mark scheme" : ""));
      await runTask({ mode: "convert", text, file, msText, msFile }, msFile || msText ? "Reading your question and mark scheme…" : "Reading your question…");
    });
  }
  async function runTask(payload, waitText) {
    setMood("think");
    const typing = showTyping();
    typing.querySelector(".bd-text").insertAdjacentHTML("beforeend", `<span class="bd-wait">${esc(waitText)}</span>`);
    let r, j = {};
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 65000);
      const P = window.Plan;
      r = await fetch("/api/buddy", { method: "POST", headers: P ? await P.authHeaders({ "Content-Type": "application/json" }) : { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: ctrl.signal });
      clearTimeout(timer);
      j = await r.json().catch(() => ({}));
      if ((r.status === 402 || r.status === 401) && P) { typing.remove(); if (await P.handleApi(r, j)) return runTask(payload, waitText); setMood("think"); say(voice(j.error || "")); return; }
    } catch { r = null; }
    typing.remove();
    if (!r || !r.ok || !j.task) {
      setMood("sad");
      say(voice(r && r.status === 429 ? "I've made a lot of questions just now. Wait a few minutes and try again." : (j.error || "I couldn't do that this time. Please try again.")));
      return;
    }
    const task = j.task;
    if (!task.starter && !task.solution) { setMood("think"); say(task.question || voice("I couldn't find a programming question in that.")); return; }
    lastTask = task;
    const res = await host.openPractice(task);
    saveTask();
    setMood("happy");
    bounce();
    say(voice(`Ready: **${task.title}**${task.marks ? ` (${task.marks} marks)` : ""}. The question is in a new tab, your starter code is next to it, and ${res.tests} test${res.tests === 1 ? "" : "s"} are in the Tests tab.`) +
      (res.checked ? "" : "\nI couldn't run the model answer, so check the expected outputs before trusting them."),
      { chips: [...(task.markScheme && task.markScheme.length ? [{ id: "mark", label: "Mark my answer" }] : []), { id: "solution", label: "Show model answer" }, { id: "hint", label: "Give me a hint" }] });
    if (task.msOfficial) say(voice(`I've got the official mark scheme (${task.markScheme.length} marking points). When you've written your answer, press **Mark my answer**.`), { quiet: true });
  }

  // ------------------------------------------------------------------ events
  function event(type, data = {}) {
    if (!host) return;
    if (type === "run-error") {
      lastError = Object.assign({ phase: data.phase }, data.error);
      hadError = true;
      setMood("sad");
      const line = pick(data.phase === "compile" ? persona.compile : persona.runtime);
      say(voice(line + (lastError.line ? ` (line ${lastError.line})` : "")), { chips: [{ id: "explain", label: "Explain it" }, ...(lastError.line ? [{ id: "line", label: "Show me" }] : [])] });
    } else if (type === "run-ok") {
      setMood("happy");
      if (hadError) { hadError = false; lastError = null; say(voice(pick(persona.fixed))); bounce(); }
      else if (Math.random() < 0.3) say(voice(pick(persona.ok)), { quiet: true });
    } else if (type === "exam") {
      const pct = data.outOf ? data.score / data.outOf : 0;
      setMood(pct >= 0.5 ? "happy" : "think");
      if (pct >= 0.7) bounce();
      say(voice(`${pct >= 0.85 ? pick(persona.allPass) : pct >= 0.5 ? pick(["Good effort!", "Nice work, that's a solid answer.", "Well done, you're getting there."]) : pick(persona.somePass)} You scored ${data.score} out of ${data.outOf}. Your marked answer is open in a new tab.`));
    } else if (type === "badge") {
      setMood("happy");
      bounce();
      const msg = `${data.icon || "🏅"} New badge: **${data.name}**!` + (data.reward ? ` You've unlocked the rare ${data.reward} theme${data.buddy ? `, where you'll meet ${data.buddy}` : ""}.` : "");
      say(msg, data.reward ? { chips: [{ id: "themes", label: "Open themes" }] } : {});
    } else if (type === "tests") {
      if (!data.total) return;
      if (data.passed === data.total) { setMood("happy"); bounce(); say(voice(pick(persona.allPass))); }
      else { setMood("think"); say(voice(pick(persona.somePass) + ` (${data.passed}/${data.total})`), { chips: [{ id: "hint", label: "Give me a hint" }] }); }
    }
  }
  function bounce() { avatarBtn.classList.remove("cheer"); void avatarBtn.offsetWidth; avatarBtn.classList.add("cheer"); }

  function setTheme(theme, greet) {
    const id = theme.id;
    const changed = id !== themeId;
    themeId = id;
    persona = PERSONAS[id] || PERSONAS.midnight;
    ui = theme.ui;
    if (!root) return;
    root.dataset.persona = persona.kind;
    renderAll();
    if (changed && greet) { setMood("happy"); bounce(); say(voice(pick(persona.hello))); }
  }

  function setOptions(o) {
    enabled = o.enabled !== false;
    chatty = o.chatty !== false;
    if (root) root.hidden = !enabled;
    if (!enabled) { hideBubble(); panel.hidden = true; }
  }

  function openPanel() {
    hideBubble();
    avatarBtn.classList.remove("has-news");
    panel.hidden = false;
    root.classList.add("open");
    if (!history.length) addMsg("bot", voice(pick(persona.hello)) + "\nAsk me anything about pseudocode, or tap a button below.");
    log.scrollTop = log.scrollHeight;
    setTimeout(() => inputEl.focus(), 50);
  }
  function closePanel() { panel.hidden = true; root.classList.remove("open"); }

  function init(h) {
    host = h;
    root = document.createElement("div");
    root.className = "buddy";
    root.dataset.mood = "happy";
    root.innerHTML = `
      <div class="bd-bubble" hidden></div>
      <section class="bd-panel" hidden aria-label="Compiler buddy">
        <header class="bd-head">
          <span class="bd-head-av"></span>
          <div class="bd-who"><div class="bd-name"></div><div class="bd-role"></div></div>
          <button class="bd-x" title="Close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </header>
        <div class="bd-log" role="log" aria-live="polite"></div>
        <div class="bd-chips">
          <button data-chip="explain">Explain my error</button>
          <button data-chip="hint">Give me a hint</button>
          <button data-chip="check">Check my code</button>
          <button data-chip="practice">Practice question</button>
          <button data-chip="convert">Use my question</button>
          <button data-chip="mark">Mark my answer</button>
          <button data-chip="papers">Past papers</button>
          <button data-chip="howto">How do I…</button>
        </div>
        <form class="bd-form"><input type="text" placeholder="Ask about loops, arrays, MOD…" aria-label="Ask your buddy" maxlength="200"><button type="submit" title="Send" aria-label="Send"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button></form>
      </section>
      <button class="bd-avatar" aria-label="Open your compiler buddy"></button>`;
    document.body.appendChild(root);
    avatarBtn = root.querySelector(".bd-avatar");
    bubble = root.querySelector(".bd-bubble");
    panel = root.querySelector(".bd-panel");
    log = root.querySelector(".bd-log");
    inputEl = root.querySelector(".bd-form input");
    chipsEl = root.querySelector(".bd-chips");

    avatarBtn.addEventListener("click", () => (panel.hidden ? openPanel() : closePanel()));
    root.querySelector(".bd-x").addEventListener("click", closePanel);
    bubble.addEventListener("click", (e) => {
      const c = e.target.closest("[data-chip]");
      if (c) { e.stopPropagation(); openPanel(); handleChip(c.dataset.chip); return; }
      openPanel();
    });
    root.addEventListener("click", (e) => {
      const c = e.target.closest(".bd-panel [data-chip]");
      if (c) handleChip(c.dataset.chip);
      const ins = e.target.closest(".bd-insert");
      if (ins) { host.insertCode(ins.dataset.code); ins.textContent = "Inserted"; setTimeout(() => { ins.textContent = "Insert"; }, 1400); }
    });
    root.querySelector(".bd-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = inputEl.value.trim();
      if (!q) return;
      inputEl.value = "";
      addMsg("user", q);
      setMood("think");
      if (examOn && !isPaperQuery(q)) { setTimeout(examBlock, 200); return; }
      if (isMarkQuery(q)) { setTimeout(() => markMine(true), 200); return; }
      if (isPaperQuery(q)) { setMood("happy"); setTimeout(() => addMsg("bot", pastPapers(q)), 200); return; }
      reply(q, () => answer(q));
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) closePanel(); });

    setTheme(host.getTheme(), false);
    setOptions(host.options());
    checkAi();
    // A short hello the first time someone meets the buddy.
    if (enabled && !localStorage.getItem("pide.buddyMet")) {
      localStorage.setItem("pide.buddyMet", "1");
      setTimeout(() => say(voice(pick(persona.hello)) + " Click me any time you need help."), 1800);
    }
  }

  window.Buddy = { init, event, setTheme, setOptions, answer, codeHints, pastPapers, PERSONAS,
    aiOn: () => ai, setExam: (on) => { examOn = !!on; } };
})();
