/* Example programs and the syntax reference shown in the IDE. */
(function (root) {
  const EXAMPLES = [
    {
      id: "welcome",
      title: "Welcome",
      group: "Basics",
      desc: "INPUT, OUTPUT and variables",
      input: "Ada\n15",
      code: `// Welcome to PseudoIDE!
// Write Cambridge O Level (2210) or IGCSE (0478) pseudocode and press Run (Ctrl+Enter).
// Lines in the Input box are read one at a time by INPUT.

DECLARE Name : STRING
DECLARE Age : INTEGER

OUTPUT "What is your name?"
INPUT Name
OUTPUT "How old are you?"
INPUT Age

OUTPUT "Hello, ", Name, "!"
IF Age >= 16
  THEN
    OUTPUT "You can sit your O Level or IGCSE exams this year."
  ELSE
    OUTPUT "In ", 16 - Age, " year(s) you will be 16."
ENDIF
`,
    },
    {
      id: "totals",
      title: "Totalling & averages",
      group: "Basics",
      desc: "Running total, count and average with a FOR loop",
      input: "5\n12\n7\n19\n3\n9",
      code: `// Read how many numbers, then each number.
// Output the total, the average, the largest and the smallest.

DECLARE Count, Index, Number, Total, Largest, Smallest : INTEGER
DECLARE Average : REAL

INPUT Count
Total ← 0
Largest ← -9999
Smallest ← 9999

FOR Index ← 1 TO Count
    INPUT Number
    Total ← Total + Number
    IF Number > Largest THEN
        Largest ← Number
    ENDIF
    IF Number < Smallest THEN
        Smallest ← Number
    ENDIF
NEXT Index

Average ← Total / Count
OUTPUT "Total:    ", Total
OUTPUT "Average:  ", ROUND(Average, 2)
OUTPUT "Largest:  ", Largest
OUTPUT "Smallest: ", Smallest
`,
    },
    {
      id: "validation",
      title: "Validation loop",
      group: "Basics",
      desc: "REPEAT … UNTIL range check",
      input: "150\n-4\n72",
      code: `// Keep asking until the mark is between 0 and 100 (range check).

DECLARE Mark : INTEGER

REPEAT
    OUTPUT "Enter a mark (0 to 100):"
    INPUT Mark
    IF Mark < 0 OR Mark > 100 THEN
        OUTPUT "Invalid mark, please try again."
    ENDIF
UNTIL Mark >= 0 AND Mark <= 100

OUTPUT "Mark accepted: ", Mark
`,
    },
    {
      id: "grades",
      title: "CASE grades",
      group: "Selection",
      desc: "CASE OF with ranges and OTHERWISE",
      input: "87\n64\n35",
      code: `// Convert three marks into grades using CASE OF.

DECLARE Mark, Counter : INTEGER
DECLARE Grade : CHAR

FOR Counter ← 1 TO 3
    INPUT Mark
    CASE OF Mark
        80 TO 100 : Grade ← 'A'
        70 TO 79  : Grade ← 'B'
        60 TO 69  : Grade ← 'C'
        50 TO 59  : Grade ← 'D'
        OTHERWISE : Grade ← 'U'
    ENDCASE
    OUTPUT "Mark ", Mark, " is grade ", Grade
NEXT Counter
`,
    },
    {
      id: "bubble",
      title: "Bubble sort",
      group: "Algorithms",
      desc: "Sort an array with an efficient bubble sort",
      input: "",
      code: `// Bubble sort with a flag to stop early when no swaps are made.

DECLARE Numbers : ARRAY[1:8] OF INTEGER
DECLARE Index, Temp, Top : INTEGER
DECLARE Swapped : BOOLEAN

Numbers[1] ← 27
Numbers[2] ← 19
Numbers[3] ← 36
Numbers[4] ← 42
Numbers[5] ← 16
Numbers[6] ← 89
Numbers[7] ← 21
Numbers[8] ← 16

Top ← 8
REPEAT
    Swapped ← FALSE
    FOR Index ← 1 TO Top - 1
        IF Numbers[Index] > Numbers[Index + 1] THEN
            Temp ← Numbers[Index]
            Numbers[Index] ← Numbers[Index + 1]
            Numbers[Index + 1] ← Temp
            Swapped ← TRUE
        ENDIF
    NEXT Index
    Top ← Top - 1
UNTIL NOT Swapped OR Top = 1

FOR Index ← 1 TO 8
    OUTPUT Numbers[Index]
NEXT Index
`,
    },
    {
      id: "search",
      title: "Linear search",
      group: "Algorithms",
      desc: "Search an array of names",
      input: "Kai",
      code: `// Linear search: stop as soon as the name is found.

DECLARE Names : ARRAY[1:6] OF STRING
DECLARE Index : INTEGER
DECLARE Found : BOOLEAN
DECLARE Target : STRING

Names[1] ← "Zara"
Names[2] ← "Omar"
Names[3] ← "Mei"
Names[4] ← "Kai"
Names[5] ← "Lena"
Names[6] ← "Ravi"

OUTPUT "Name to find:"
INPUT Target
Found ← FALSE
Index ← 1
WHILE Index <= 6 AND NOT Found DO
    IF Names[Index] = Target THEN
        Found ← TRUE
    ELSE
        Index ← Index + 1
    ENDIF
ENDWHILE

IF Found THEN
    OUTPUT Target, " found at position ", Index
ELSE
    OUTPUT Target, " is not in the list"
ENDIF
`,
    },
    {
      id: "subroutines",
      title: "Procedures & functions",
      group: "Subroutines",
      desc: "Parameters, RETURN, recursion and BYREF",
      input: "",
      code: `// Subroutines: a recursive FUNCTION, a PROCEDURE and BYREF parameters.

FUNCTION Factorial(N : INTEGER) RETURNS INTEGER
    IF N <= 1 THEN
        RETURN 1
    ENDIF
    RETURN N * Factorial(N - 1)
ENDFUNCTION

FUNCTION IsPrime(Value : INTEGER) RETURNS BOOLEAN
    DECLARE Divisor : INTEGER
    IF Value < 2 THEN
        RETURN FALSE
    ENDIF
    Divisor ← 2
    WHILE Divisor * Divisor <= Value
        IF Value MOD Divisor = 0 THEN
            RETURN FALSE
        ENDIF
        Divisor ← Divisor + 1
    ENDWHILE
    RETURN TRUE
ENDFUNCTION

PROCEDURE Stars(Count : INTEGER)
    DECLARE Line : STRING
    DECLARE i : INTEGER
    Line ← ""
    FOR i ← 1 TO Count
        Line ← Line & "*"
    NEXT i
    OUTPUT Line
ENDPROCEDURE

PROCEDURE Swap(BYREF A : INTEGER, B : INTEGER)
    DECLARE Temp : INTEGER
    Temp ← A
    A ← B
    B ← Temp
ENDPROCEDURE

DECLARE X, Y, i : INTEGER

OUTPUT "5! = ", Factorial(5)
OUTPUT "10! = ", Factorial(10)

FOR i ← 1 TO 5
    CALL Stars(i)
NEXT i

OUTPUT "Primes below 30:"
FOR i ← 1 TO 30
    IF IsPrime(i) THEN
        OUTPUT i
    ENDIF
NEXT i

X ← 3
Y ← 8
CALL Swap(X, Y)
OUTPUT "After swap: X = ", X, ", Y = ", Y
`,
    },
    {
      id: "strings",
      title: "String handling",
      group: "Strings",
      desc: "LENGTH, SUBSTRING, UCASE and LCASE",
      input: "Racecar",
      code: `// String handling: reverse a word, count vowels, check for a palindrome.

DECLARE Word, Reversed, Letter : STRING
DECLARE Index, Vowels : INTEGER

OUTPUT "Enter a word:"
INPUT Word

Reversed ← ""
Vowels ← 0
FOR Index ← LENGTH(Word) TO 1 STEP -1
    Letter ← SUBSTRING(Word, Index, 1)
    Reversed ← Reversed & Letter
    CASE OF LCASE(Letter)
        'a', 'e', 'i', 'o', 'u' : Vowels ← Vowels + 1
    ENDCASE
NEXT Index

OUTPUT "Upper case: ", UCASE(Word)
OUTPUT "Reversed:   ", Reversed
OUTPUT "Length:     ", LENGTH(Word)
OUTPUT "Vowels:     ", Vowels

IF LCASE(Reversed) = LCASE(Word) THEN
    OUTPUT Word, " is a palindrome!"
ELSE
    OUTPUT Word, " is not a palindrome."
ENDIF
`,
    },
    {
      id: "matrix",
      title: "2D arrays",
      group: "Arrays",
      desc: "Nested loops over a two-dimensional array",
      input: "",
      code: `// Fill a 2D array with a times table, then output each row.

CONSTANT Size ← 6
DECLARE Table : ARRAY[1:6, 1:6] OF INTEGER
DECLARE Row, Col : INTEGER
DECLARE Line : STRING

FOR Row ← 1 TO Size
    FOR Col ← 1 TO Size
        Table[Row, Col] ← Row * Col
    NEXT Col
NEXT Row

FOR Row ← 1 TO Size
    Line ← ""
    FOR Col ← 1 TO Size
        IF Table[Row, Col] < 10 THEN
            Line ← Line & "  "
        ELSE
            Line ← Line & " "
        ENDIF
        Line ← Line & NUM_TO_STR(Table[Row, Col])
    NEXT Col
    OUTPUT Line
NEXT Row
`,
    },
    {
      id: "files",
      title: "File handling",
      group: "Files",
      desc: "OPENFILE, WRITEFILE, READFILE and EOF",
      input: "",
      code: `// Write some lines to a text file, then read them back.
// Open the Files tab to see (and edit) Scores.txt after running.

DECLARE Line : STRING
DECLARE Count : INTEGER

OPENFILE "Scores.txt" FOR WRITE
WRITEFILE "Scores.txt", "Amina,91"
WRITEFILE "Scores.txt", "Ben,78"
WRITEFILE "Scores.txt", "Chen,85"
CLOSEFILE "Scores.txt"

OPENFILE "Scores.txt" FOR APPEND
WRITEFILE "Scores.txt", "Dev,66"
CLOSEFILE "Scores.txt"

Count ← 0
OPENFILE "Scores.txt" FOR READ
WHILE NOT EOF("Scores.txt")
    READFILE "Scores.txt", Line
    Count ← Count + 1
    OUTPUT Count, ": ", Line
ENDWHILE
CLOSEFILE "Scores.txt"

OUTPUT Count, " records read."
`,
    },
    {
      id: "guess",
      title: "Guessing game",
      group: "Interactive",
      desc: "RANDOM numbers with interactive input",
      input: "",
      code: `// Guess the number! The Input box is empty, so you will be asked
// to type each guess straight into the Output console.

DECLARE Secret, Guess, Tries : INTEGER

Secret ← INT(RANDOM() * 100) + 1
Tries ← 0
OUTPUT "I am thinking of a number from 1 to 100."

REPEAT
    INPUT "Your guess: ", Guess
    Tries ← Tries + 1
    IF Guess < Secret THEN
        OUTPUT "Too low!"
    ELSE
        IF Guess > Secret THEN
            OUTPUT "Too high!"
        ENDIF
    ENDIF
UNTIL Guess = Secret

OUTPUT "Correct! You took ", Tries, " guesses."
`,
    },
    {
      id: "binary",
      title: "Denary to binary",
      group: "Algorithms",
      desc: "DIV and MOD to convert number bases",
      input: "202",
      code: `// Convert a denary number to an 8-bit binary string using DIV and MOD.

DECLARE Denary, Remainder, Bit : INTEGER
DECLARE Binary : STRING

OUTPUT "Enter a number from 0 to 255:"
INPUT Denary

Binary ← ""
FOR Bit ← 1 TO 8
    Remainder ← Denary MOD 2
    Binary ← NUM_TO_STR(Remainder) & Binary
    Denary ← Denary DIV 2
NEXT Bit

OUTPUT "Binary: ", Binary
`,
    },
  ];


  // ---------------------------------------------------------------------------
  // Rainfall statistics (2210 / 0478 exam-style question) with Codeforces-style tests.
  // Expected outputs are worked out here straight from the question, not by
  // running the pseudocode, so the tests check the program and the compiler.
  // ---------------------------------------------------------------------------
  const RAINFALL_CODE = `// Rainfall statistics for one year (365 days)
// Load the Tests tab and press "Run all tests" to check it.

// array and variable declaration
DECLARE Rainfall : ARRAY[1:365] OF REAL
DECLARE Index : INTEGER
DECLARE TotalRain : REAL
DECLARE AverageRain : REAL
DECLARE NoRain : INTEGER
DECLARE DryDays : INTEGER
DECLARE MaxDryDays : INTEGER

// initialising array
FOR Index ← 1 TO 365
    Rainfall[Index] ← 0
NEXT Index

// daily input of rainfall
FOR Index ← 1 TO 365
    OUTPUT "Input the rainfall measurement for day ", Index
    INPUT Rainfall[Index]
NEXT Index

// finding the total and average rainfall
TotalRain ← 0
FOR Index ← 1 TO 365
    TotalRain ← TotalRain + Rainfall[Index]
NEXT Index
// average daily rainfall to 4dp
AverageRain ← ROUND(TotalRain / 365, 4)
// total rainfall in cm to 2dp
TotalRain ← ROUND(TotalRain / 10, 2)

// counting the number of days with no rain
NoRain ← 0
FOR Index ← 1 TO 365
    IF Rainfall[Index] = 0
      THEN
        NoRain ← NoRain + 1
    ENDIF
NEXT Index

// finding the longest number of consecutive rain free days
IF NoRain > 0
  THEN
    MaxDryDays ← 1
    DryDays ← 1
    FOR Index ← 1 TO 365 - 1
        IF Rainfall[Index] = 0 AND Rainfall[Index + 1] = 0
          THEN
            DryDays ← DryDays + 1
            IF DryDays > MaxDryDays
              THEN
                MaxDryDays ← DryDays
            ENDIF
          ELSE
            DryDays ← 1
        ENDIF
    NEXT Index
  ELSE
    MaxDryDays ← 0
    DryDays ← 0
ENDIF

// outputting the statistics with messages
OUTPUT "The total rainfall for the year was ", TotalRain, " cm"
OUTPUT "The average daily rainfall was ", AverageRain, " mm"
OUTPUT "The total number of days with no rainfall was ", NoRain, " day(s)"
OUTPUT "The longest period with no rainfall was ", MaxDryDays, " day(s)"

// checking if there was a drought
IF MaxDryDays >= 15
  THEN
    OUTPUT ""
    OUTPUT "There was a drought this year because the longest period with no rainfall was 15 days or longer"
  ELSE
    OUTPUT ""
    OUTPUT "There was no drought this year, because the longest period with no rainfall was shorter than 15 days"
ENDIF
`;

  function rainfallTests() {
    const show = (v) => String(parseFloat(v.toPrecision(12)));
    const round = (x, p) => {
      const clean = Number(x.toPrecision(15));
      return Number(Math.sign(clean) * Math.round(Math.abs(clean) + "e" + p) + "e-" + p);
    };
    const days = (fn) => Array.from({ length: 365 }, (_, i) => fn(i + 1));
    const make = (name, values) => {
      const lines = values.map((_, i) => `Input the rainfall measurement for day ${i + 1}`);
      const total = values.reduce((a, b) => a + b, 0);
      const noRain = values.filter((v) => v === 0).length;
      let best = 0, run = 0;
      for (const v of values) { run = v === 0 ? run + 1 : 0; best = Math.max(best, run); }
      lines.push(
        `The total rainfall for the year was ${show(round(total / 10, 2))} cm`,
        `The average daily rainfall was ${show(round(total / 365, 4))} mm`,
        `The total number of days with no rainfall was ${noRain} day(s)`,
        `The longest period with no rainfall was ${best} day(s)`,
        "",
        best >= 15
          ? "There was a drought this year because the longest period with no rainfall was 15 days or longer"
          : "There was no drought this year, because the longest period with no rainfall was shorter than 15 days",
      );
      return { name, input: values.map(show).join("\n"), expected: lines.join("\n") };
    };
    return [
      make("Every day 10 mm", days(() => 10)),
      make("No rain all year", days(() => 0)),
      make("Days 1–15 dry, 5 mm after (drought boundary)", days((d) => (d <= 15 ? 0 : 5))),
      make("Days 1–14 dry, 5 mm after (just no drought)", days((d) => (d <= 14 ? 0 : 5))),
      make("Last 15 days dry, 2 mm before", days((d) => (d >= 351 ? 0 : 2))),
      make("Alternating dry and 3 mm days", days((d) => (d % 2 === 1 ? 0 : 3))),
      make("Only day 1 dry, 1 mm after", days((d) => (d === 1 ? 0 : 1))),
      make("Every day 2.5 mm (decimals)", days(() => 2.5)),
      make("Dry on days 1–10 and 12–31, 4 mm otherwise", days((d) => ((d <= 10 || (d >= 12 && d <= 31)) ? 0 : 4))),
      make("Mixed values, dry every 13th day", days((d) => (d % 13 === 0 ? 0 : ((d * 37) % 29) / 2))),
    ];
  }

  EXAMPLES.push({
    id: "rainfall",
    title: "Rainfall statistics",
    group: "Exam practice",
    desc: "365-day array question with 10 ready-made tests",
    input: rainfallTests()[0].input,
    code: RAINFALL_CODE,
    tests: rainfallTests(),
  });

  const REFERENCE = [
    {
      title: "Variables & constants",
      items: [
        { label: "Declare a variable", code: "DECLARE Total : INTEGER" },
        { label: "Several at once", code: "DECLARE Name, Town : STRING" },
        { label: "Data types", code: "INTEGER  REAL  CHAR  STRING  BOOLEAN" },
        { label: "Constant", code: "CONSTANT Pi ← 3.142" },
        { label: "Assignment", code: "Total ← Total + 1", note: "Type <- and it becomes ←" },
      ],
    },
    {
      title: "Input & output",
      items: [
        { label: "Input a value", code: "INPUT Name" },
        { label: "Output values", code: 'OUTPUT "Total is ", Total' },
        { label: "Join strings", code: 'FullName ← First & " " & Last' },
      ],
    },
    {
      title: "Operators",
      items: [
        { label: "Arithmetic", code: "+  -  *  /  ^  DIV  MOD" },
        { label: "Comparison", code: "=  <>  <  >  <=  >=" },
        { label: "Logical", code: "AND  OR  NOT" },
        { label: "Integer division", code: "Quotient ← 17 DIV 5    // 3\nRemainder ← 17 MOD 5   // 2" },
      ],
    },
    {
      title: "Selection",
      items: [
        { label: "IF … THEN … ELSE", code: 'IF Mark >= 50\n  THEN\n    OUTPUT "Pass"\n  ELSE\n    OUTPUT "Fail"\nENDIF' },
        { label: "CASE OF", code: "CASE OF Choice\n    1 : OUTPUT \"Add\"\n    2 : OUTPUT \"Delete\"\n    3 TO 5 : OUTPUT \"Edit\"\n    OTHERWISE : OUTPUT \"Invalid\"\nENDCASE" },
      ],
    },
    {
      title: "Iteration",
      items: [
        { label: "Count-controlled", code: "FOR Count ← 1 TO 10\n    OUTPUT Count\nNEXT Count" },
        { label: "With STEP", code: "FOR Count ← 10 TO 0 STEP -2\n    OUTPUT Count\nNEXT Count" },
        { label: "Pre-condition", code: "WHILE Number <> 0 DO\n    INPUT Number\nENDWHILE" },
        { label: "Post-condition", code: "REPEAT\n    INPUT Number\nUNTIL Number > 0" },
      ],
    },
    {
      title: "Arrays",
      items: [
        { label: "1D array", code: "DECLARE Scores : ARRAY[1:30] OF INTEGER\nScores[1] ← 95" },
        { label: "2D array", code: "DECLARE Board : ARRAY[1:3, 1:3] OF CHAR\nBoard[2, 3] ← 'X'" },
      ],
    },
    {
      title: "Procedures & functions",
      items: [
        { label: "Procedure", code: "PROCEDURE Greet(Name : STRING)\n    OUTPUT \"Hello \", Name\nENDPROCEDURE\n\nCALL Greet(\"Sam\")" },
        { label: "Function", code: "FUNCTION Square(N : INTEGER) RETURNS INTEGER\n    RETURN N * N\nENDFUNCTION\n\nOUTPUT Square(7)" },
        { label: "BYREF parameter", code: "PROCEDURE AddOne(BYREF Value : INTEGER)\n    Value ← Value + 1\nENDPROCEDURE" },
      ],
    },
    {
      title: "File handling",
      items: [
        { label: "Write a file", code: 'OPENFILE "Data.txt" FOR WRITE\nWRITEFILE "Data.txt", "Hello"\nCLOSEFILE "Data.txt"' },
        { label: "Read a file", code: 'OPENFILE "Data.txt" FOR READ\nWHILE NOT EOF("Data.txt")\n    READFILE "Data.txt", Line\n    OUTPUT Line\nENDWHILE\nCLOSEFILE "Data.txt"' },
        { label: "Modes", code: "FOR READ   FOR WRITE   FOR APPEND" },
      ],
    },
    {
      title: "Comments",
      items: [{ label: "Single-line comment", code: "// This is a comment" }],
    },
  ];

  root.PSEUDO_EXAMPLES = EXAMPLES;
  root.PSEUDO_REFERENCE = REFERENCE;
  if (typeof module !== "undefined" && module.exports) module.exports = { EXAMPLES, REFERENCE };
})(typeof window !== "undefined" ? window : globalThis);
