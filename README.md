# React + Vite

## Scheduled archive access emails

When a scheduled tier opens, students receive one update for their role per
check. The email recommends only newly accessible internal school exam papers
from the extra-practice tiers, not papers already available or linked to
dashboard assessments. Paper links open the preview in Archive Search after
sign-in and still require normal access. Email copy uses the student's saved
site language (Traditional Chinese or English); paper titles stay as saved in
the archive. Immediate Access does not send an email.

To preview the email with a real paper link without sending anything, replace
`ARCHIVE_DOCUMENT_ID` with an accessible archive record ID and run this in
PowerShell from the repository root (`en` for English, `zh` for Traditional
Chinese). Then open `tier-unlock-preview.html` and click the paper link.

```powershell
node -e "const { buildTierUnlockEmail } = require('./functions/tier-unlock-email.cjs'); const email = buildTierUnlockEmail(process.argv[1], [{ id: process.argv[2], title: 'S4 History Exam' }]); require('node:fs').writeFileSync('tier-unlock-preview.html', '<!doctype html><meta charset=utf-8>' + email.html)" zh ARCHIVE_DOCUMENT_ID
```

## Knowledge Test

Selecting a multiple-choice option submits and checks it immediately. For
fill-in-the-blank, matching and sequencing questions, select **Check answer**
when ready. Checked answers are saved and cannot be changed. Students still
select **Submit exercise** at the end to record completion or assignment credit.

In **Question bank → Student reports**, the superadmin can fix and release a
reported record, release it without changes, or delete an invalid question or
selected timeline event and notify the student. Deleting a record does not
change previous exercises or their reports.

The old **International Cooperation** topic is no longer used for new tests.
Add questions and timeline events under **International Economic Cooperation**
or **International Social and Cultural Cooperation**. Replace old presets,
assignments and schedules that reference the retired topic. To remove the
old bank records, the superadmin can export a backup and then use **Question
bank → Maintenance → Remove retired International Cooperation records**.

## Saved list documents

PDFs viewed or downloaded from the saved list have no added watermark for any
user, including non-admin accounts. Existing access permissions still apply.

## Saving generator drafts

Use **Save document** at any step to save the current paper, marking scheme
and settings, even if the draft isn't ready to export. The same ten private
slots per administrator are shared by practice exercises, quizzes, and
S1–S6 exams. On the first step, open **Save or load a document** to reopen a
slot at its saved step or delete it. Older DBQ-only saves open as DBQ practice
because they did not store an exam type or cover settings.

Until work is saved to a slot, the generator keeps a recovery copy in that
browser. After an accidental close, open the generator again on the same
computer and account and choose **Restore** or **Discard**. Saving to a slot
removes the copy, and copies are deleted after 14 days. Anyone using the same
Windows account could read them, so use **Discard** on a shared computer.

Word downloads don't update save slots. A save includes manual edits and
applied imports, not pending import files or unapplied AI replies.

On wide screens, the generator places the editor on the left and the live
preview on the right. On smaller screens the paper preview follows the
editor. The preview shows work in progress; **Refresh exam preview** checks
the final S4–S6 instructions and numbering. Word determines page breaks.

## Page view

DBQ and essay practice, S4–S6 exams and S1–S3 exams open in **Page view**, where
you click the A4 page and type. Add
questions and sources with the **+** buttons on the page, beside the settings, or
under **Insert**. Settings for the selected part appear beside the page. Numbers,
source letters, totals, cover instructions and footers are filled in
automatically, and source letters in question wording follow when sources move.

- **B** or Ctrl+B makes words bold italic (bold in Chinese). S1–S3 papers have no bold.
- In a table, Tab moves to the next cell and adds a row at the end. Drag a column
  edge to resize it. Tables copied from Word or Excel fill the cells.
- For bilingual papers, switch between English and 中文 in the toolbar.
- In S4–S6 exams, a new DBQ starts with questions (a), (b) and (c). Each DBQ
  needs a topic, because the cover tells students it is printed above the question.
- **Check paper** lists what would stop the Word download, then things worth a look.
- Page ends are estimates; Word decides the final breaks.

In practice papers and S4–S6 exams, **Marking scheme** in the toolbar opens the
marking scheme as a second A4 document beside the paper. The **Marking scheme**
step opens it too. Click a question on either side and the other side scrolls
to it, or use **Write its marking scheme** beside a question. Type answers on
the page: Enter starts the next answer and Backspace at its start joins it to
the one above. Under the selected question's scheme, dashed buttons add an
answer, a heading or a level, and switch "e.g." and full width on or off. The
box above the page keeps only the descriptor preset and Delete. Essay rubrics
and suggested points are on the same pages: type each band, and Enter starts
the next point. The scheme shows the language chosen in the toolbar and
matches the Word marking scheme.

Essay practice and quiz worksheets get the same steps in Page view: type the
questions on the paper, then write the scheme beside it. In Basic view they keep
the single **Essays** step.

**Import or draft with Grok** appears on every step except Download, in two
separate parts. **Data-based questions**: choose a PDF or photos, tick the box,
**Send to Grok**, then put the DBQs in the paper. **Essays**: import essay
questions and schemes the same way, or let Grok draft one essay's rubric or
points from the reference files. To paste a reply from another AI, open
**Other ways**.

**Basic view** has the original forms for the same draft, and the last view chosen
is remembered in that browser. Phones and windows narrower than 860 pixels use
Basic view.

The page repeats the cover wording in `functions/marking-scheme/examPaper.cjs`.
`page-view/seniorPageView.test.js` fails if the two differ, so change both together.

## S1–S3 exam question papers

In the marking scheme generator, select **S1–S3 exams** to make an English
History question paper. The exam cover fills in the timetable duration for
the standard tests and examinations when you choose the form and title.
Pre-Mock, Mock and manually titled papers need a duration entered by hand.

On the junior **Paper type** step, select **Load S3 First Term Uniform Test
sample** to start with a 40-minute, 50-mark paper with all six sections filled
in. The admin-only sample uses the wording of the 2026–2027 S3 History
First Term Uniform Test (v2), including its original spelling and punctuation.
It marks where the cartoons, flags and map go. In Word, select the bracketed
placeholder text and paste the image over it. Adjust page breaks if needed.

Use **Sections overview** to set each section's marks and answer sheet.
In Multiple-choice, Matching and Data-Based Questions, switch **Editor view**
to **One at a time** to use the Previous and Next arrows. The editor and live
preview show one question or set together, keeping questions linked to a source
and all layouts in a matching set together. Switch back to **All at once**
without changing the draft. Senior exams offer the same view by DBQ set for
question-paper wording, sources and marking-scheme answers.

Part A starts with ten multiple-choice questions. In a prompt, put the
question on the first line and each statement on a new line. Statements are
labelled (i), (ii), (iii), and valid numeric references such as `(1)` in
older options are displayed as Roman numerals. Options A–D use two columns by
default; stack longer options in one column as needed.
To add a shared source above one or more questions, add it to the first
question in the group, select the last question, and use
`{questions}` in the instruction for an automatic range. Add a boxed passage,
a photo placeholder, or both. The Word placeholder is a single line of text
with no box or extra blank lines.
Previously saved images are kept in the draft but also export as placeholders.

In **Matching**, marks come from **Sections overview**. Combine paired
columns, numbered or lettered tables and figure placeholders in print order.
Default headings share one letter sequence across the section, for example
**Column A**, **Column B**, **Table C** and **Table D**. Enter a heading to
override the default.
Paired columns always stand alone. Link tables and figures to share instructions
or start a new set. Each set gets automatic instructions that you can override.
Select **Choices may be used more than once** to add that rule to the automatic
instructions. Each item can contain text, a photo placeholder, or both.
Only numbered items count toward question
numbers. Sections assigned to the MC answer sheet continue the numbering;
other sections start at 1.

In **Sequencing**, add a topic and three events (A–C) to each question.
In **Fill-in-the-blanks**, type `[blank]` wherever an answer goes. You can
insert several in one statement; letters continue across the section.
In **Short Questions**, enter a prompt and optionally a mark value (`3`) or a
breakdown (`Similarity: 1 mark; Difference: 2 marks`). Marks align at the right
margin and move to the next line if they do not fit. All three section types
use the regular answer sheet. Marks are required for every short question
when the section contains more than one.

In **Data-Based Questions**, add one or more numbered DBQ sets. Each set has
one or two sources with an inline description, a boxed extract or photo
placeholder, and its own questions. Optional captions and glossary notes
appear below the source in the preview and in Word. Source letters continue
in print order across the section; question letters restart at (a) for each set. Add
subquestions for labels such as (a)(i) and (a)(ii). The set instruction updates
automatically. Each standalone question and subquestion needs marks before
export; marks for a shared prompt or the whole set are optional. The section
instruction reads "question" for one set and "questions" for more, unless you
write your own.
DBQs use the regular answer sheet.

**Download** creates a Word paper. Sections without a supported layout are
headings only, so a paper containing them downloads as a draft to finish in Word.

### S1–S3 answer sheet

The **Answer sheet** step (or the **Answer sheet** button in Page view) shows
the answer sheet beside the question paper. It uses the paper's heading and
questions, so there is nothing to fill in twice:

- Multiple-choice and Matching get numbered boxes: up to 12 in one row, more in
  rows of 10, or rows of 12 when there are more than 20. Sections on the MC
  answer sheet share one heading, for example
  "Sections A-B: Multiple-choice questions and Matching (25 marks)", and a line
  telling students to use the MC answer sheet.
- Sequencing gets three answer lines per row, each with two arrows.
- Fill-in-the-blanks gets lettered boxes: up to 5 in one row, more in rows of 4.
- Short questions and DBQs get ruled answer spaces labelled 1, 2 or a, b, ci,
  cii. Student writing rows are 10% taller than marking-scheme rows in both
  the preview and Word. The number of lines follows the marks (1 mark: 1 line, 2 marks: 2
  lines, 3 marks or more: 2 lines per mark). Breakdowns print as "(2+4 marks)".

Click an answer space to add or remove lines (**+ Line** and **− Line**) or to
type guidance in any of its lines, such as "The author held a positive/negative*
attitude. (*Circle the correct answer)". Enter moves to the next line. Basic
view has the same settings with a live preview (one line of guidance per ruled
line). **Download Word answer sheet** on the Download step creates the Word
file, whose footer ends in "AS".

In Page view, add a part of any kind after a section with **+ Next part** at
the end of that section.

### S1–S3 marking scheme

With the answer sheet open in Page view, switch to **Marking scheme**. It is the
answer sheet with the heading "Marking Scheme", a footer ending in "MS", and the
answers typed into the same boxes and lines:

- Every section gets its own answer boxes, even when students use the MC answer
  sheet.
- Answers are red. Select words and press **Red** to make them black, or red
  again. Guidance from the answer sheet shows in black and can be changed here
  without changing the answer sheet. Lines not changed here keep following the
  answer sheet.
- Enter goes to the next line; at the end of a space it adds a line. **+ Line**
  and **− Line** (or the number in the settings) give the marking scheme more or
  fewer lines than the answer sheet, without changing the answer sheet.
- **Check answers** highlights the letters typed for multiple-choice and
  matching questions on the question paper, for proofreading. It is not printed.
- **Clear marking scheme** removes every answer, colour change and marking
  scheme line count after you confirm. The question paper and answer sheet stay.

The S3 sample comes with its marking scheme filled in.

**Download Word marking scheme** on the Download step creates the Word file.

## Essay marking schemes

Start by choosing **Practice & quizzes** or **S4–S6 exams**. Use the shortcuts
to jump to the DBQ editor, essay editor, or Word downloads. Imports and Grok
drafting are in **Import or draft with Grok**.

Enter the essay criteria and optional suggested points on the marking-scheme
pages in Page view, or in the manual editor in Basic view. The live preview and Word download use whatever is currently in
the editor, whether written by hand or applied from an AI draft. Save your draft
before leaving or reloading the editor.

For practice or quizzes, turn on **Add worksheet heading** in the essay editor
to use the same academic year, form and labels as the DBQ worksheet. The essay
heading does not include student details or a score box.

In **S4–S6 exams**, use **Download exam marking scheme** to produce one Word
file per selected language. A combined exam includes DBQs in Part A and essays
in Part B. Single-part schemes omit the part letter; the four-DBQ and essay-only
setups identify Paper 1 and Paper 2 in the heading and page footer.

To transcribe DBQs, open **Import or draft with Grok** and use its
**Data-based questions** part after choosing the setup. A draft may hold fewer DBQs than the exam, so you can import one and
write the other yourself. Choose which DBQ each imported one replaces, add it
as a new DBQ, or leave it out; in Page view, **Choose places on the paper**
puts a button on each DBQ instead. Its sources, questions and marking scheme
replace that DBQ only, and source letters in the wording are updated. Undo
reverses it. **Replace every DBQ** replaces the whole DBQ editor. For essays in practice or
exams, use the **Essays** part: select the language, choose the files, approve
the Grok request, and review the returned draft before applying it. Essay questions,
criteria and points go to the essay you choose for each one, so a single
scheme can fill Essay 3, for example. Questions already in the paper are kept
unless you untick that. Blank imported fields leave existing content alone. In a combined
exam, use the two parts separately. Essay imports don't need the reference files
or change exam cover settings.

To let Grok draft an essay, set up **Reference files for Grok** in the **Essays**
part for the language you teach in.
**Generate rubric table** uses two rubric examples for the selected question
type. **Generate suggested points** uses the revision notes for the selected
topic and the matched Essay Skill Book pages. To set up that match, enter the
essay question type ID in the reference files, select a configured Skill Book
section for the same language, and save the match. If no sections are listed,
configure the essay PDF and its page ranges in Skill Books first.

Preview and apply each AI draft separately. Suggested points give historical
arguments without declaring an overall stance. Notes citations are kept in the AI
review and are not included in the live marking scheme preview or Word export.
AI suggestions are limited to
40 English words or 80 Chinese characters per point (excluding Chinese
punctuation and spaces); manual and imported points are not subject to those limits.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
