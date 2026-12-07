# Google Play store listing (draft)

Paste into Play Console → **Grow → Store presence → Main store listing**. Character limits are Google's.
Graphics in this folder are made by `scripts/store-screenshots.mjs` + `scripts/store-frames.py` (see `docs/STORE-RELEASE.md`).

| Field | Value |
| --- | --- |
| App name (max 30) | PseudoIDE: Pseudocode Compiler |
| Short description (max 80) | Write, run and fix O Level 2210 and IGCSE 0478 pseudocode on your phone. |
| App icon (512×512) | `store/icon-512.png` |
| Feature graphic (1024×500) | `store/feature-graphic.png` |
| Phone screenshots (2–8, 1080×1920) | `store/screenshots/01-code.png` … `08-themes.png` (not the `raw/` folder): code, output, error, debugger, flowchart, buddy, exam marking, themes |
| 7-inch and 10-inch tablet screenshots (1920×1080) | `store/screenshots/tablet-1-code.png`, `tablet-2-buddy.png` (upload the same two for both sizes) |
| Category | Education |
| Tags | Education, Programming / Coding, Study tools |
| Contact email | (your support email) |
| Website | https://pseudocodecompiler.vercel.app |
| Privacy policy | https://pseudocodecompiler.vercel.app/privacy.html |

Note on names: "Cambridge" is a trademark of Cambridge University Press & Assessment. Keep it out of the app name and icon;
it's fine to say the app *follows* the Cambridge pseudocode guide in the description, and that it isn't affiliated.

## Full description (max 4000)

```
PseudoIDE turns your phone into a pseudocode compiler for O Level Computer Science (2210) and IGCSE Computer Science (0478). Write an algorithm, press Run, and see exactly what it does, just like in Paper 2.

WRITE IT QUICKLY
• A key row above the keyboard adds ←, brackets and whole IF, FOR, WHILE, REPEAT, CASE, PROCEDURE and FUNCTION blocks in one tap
• Typing <- turns into ← automatically
• Syntax colours and line numbers, like a real code editor
• Undo and redo, and one-tap formatting to exam-style indentation
• Markdown notes next to your programs, for your revision

RUN IT FOR REAL
• A real compiler that follows the Cambridge pseudocode guide: DECLARE, CONSTANT, arrays (1D and 2D), procedures and functions with BYVAL / BYREF, CASE OF, string functions, DIV and MOD, file handling and more
• Put your INPUT values in the Input tab, or type them while the program runs
• Stuck in an endless loop? Press Stop

SEE HOW IT WORKS
• Debugger: step through your program line by line with a live trace table, just like the ones in the exam
• Flowcharts: see any program drawn with the exam symbols
• Tests: check your program against test data and see which cases pass

FIX MISTAKES FAST
• Errors are explained in plain English and tell you the exact line ("Index 6 is out of range for array Marks[1:5]")
• Problems are checked while you type
• Tap "Show line" to jump straight to the problem

ASK YOUR BUDDY (AI)
• The compiler buddy explains your error, gives a hint or answers any pseudocode question
• Practice questions on any topic, or turn a question from your own paper into a task
• Get your answer marked against a mark scheme, with feedback on what to improve
• It gives hints instead of doing your work for you

LEARN AS YOU GO
• Example programs for every topic: totalling, validation, bubble sort, linear search, 2D arrays, string handling, files and more
• The full syntax guide, with snippets you can insert into your code
• Exam mode, badges and a daily practice reminder

CLASSES FOR TEACHERS AND STUDENTS
• Teachers create a class, set tasks with tests and a mark scheme, and see every student's results
• Let the buddy write a class task for you: pick a topic and it writes the question, tests and mark scheme
• Class settings: rename a class, add a description, make a new join code, or archive it at the end of the year
• Students join with a code, hand in from their phone, and can see their classmates' profiles
• Mark an exam: teachers add a school exam's questions and a student's answers (photos or PDFs are fine). The buddy marks every part, using your mark scheme if you have one

YOUR WORK, YOUR PHONE
• Works offline: programs are saved on your phone, and backed up to your account if you sign in
• A free account works in the app and on the PseudoIDE website, with your own profile picture and bio
• 16 themes, from Midnight and Daylight to Ocean Depths and Neon Arcade, each with its own buddy character
• English and Urdu
• Works on tablets too, with the code and output side by side
• No ads

PseudoIDE is an independent study tool. It follows the published Cambridge pseudocode guide but is not made, approved or endorsed by Cambridge University Press & Assessment.
```

## What's new (first release, max 500)

```
First release: write, run and debug O Level 2210 / IGCSE 0478 pseudocode. Plain-English errors, a debugger with trace tables, flowcharts, tests, an AI buddy with practice questions and marking, classes for teachers and students with AI-written tasks, exam marking for teachers, 16 themes, Urdu and tablet support.
```

## App access (Play Console → Policy → App content → App access)

Choose "All or some functionality is restricted" and add these instructions (fill in the login you created):

```
Most of the app works without an account. To see Classes and Mark an exam, sign in on the Account tab with this teacher account:
Username: <review teacher username>
Password: <review teacher password>
Then open Account → My classes. The class "Review class" has a student task; "Mark an exam" is at the top of the class list. AI features need an internet connection.
```

Create the account on the website (person button → I'm a new user → Teacher) with an email you can read, confirm the
email, then sign in and create a class named "Review class". Don't reuse a personal password.
