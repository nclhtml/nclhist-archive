import { rgb, StandardFonts } from 'pdf-lib';

// TrueType (glyf) builds are required: pdf-lib corrupts CFF-based Noto CJK OTFs when subsetting.
export const DSE_CJK_FONT_URLS = {
  serif: 'https://fonts.gstatic.com/s/notoseriftc/v37/XLYzIZb5bJNDGYxLBibeHZ0BnHwmuanx8cUaGX9aMOpD.ttf',
  sans: 'https://fonts.gstatic.com/s/notosanstc/v40/-nFuOG829Oofr2wohFbTp9ifNAn722rq0MXz76Cy_Co.ttf',
  sansBold: 'https://fonts.gstatic.com/s/notosanstc/v40/-nFuOG829Oofr2wohFbTp9ifNAn722rq0MXz70e1_Co.ttf'
};

const BLACK = rgb(0, 0, 0);

const CJK_RE = /[\u2E80-\u2FFF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u3190-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;
// Punctuation that should use full-width CJK glyphs inside Chinese text.
const ZH_PUNCTUATION_RE = /[\u00B7\u2014\u2015\u2018\u2019\u201C\u201D\u2026]/;
const LINE_START_FORBIDDEN_RE = /[、。，．：；？！）」』》〉】〕”’…—,.;:?!)\]]/;
const LINE_END_FORBIDDEN_RE = /[（「『《〈【〔“‘]/;
const NON_WIN_ANSI_RE = /[^\t\n\r\u0020-\u00FF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201A\u201C-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/;

export const textNeedsCjkFont = text => NON_WIN_ANSI_RE.test(String(text || ''));

// Uncompressed sizes; Google serves these gzipped, so Content-Length can't measure progress.
const CJK_FONT_APPROX_BYTES = {
  serif: 9_900_000,
  sans: 7_100_000,
  sansBold: 7_100_000
};

// Reads a fetch response while reporting the fraction downloaded (0–1).
export const readResponseWithProgress = async (response, onProgress, expectedBytes = 0) => {
  const encoding = response.headers?.get?.('content-encoding');
  // A compressed Content-Length is smaller than the bytes the stream yields.
  const declared = encoding && encoding !== 'identity' ? 0 : Number(response.headers?.get?.('content-length'));
  const total = declared || expectedBytes;
  const reader = response.body?.getReader?.();

  if (!reader) {
    const buffer = await response.arrayBuffer();
    onProgress?.(1);
    return buffer;
  }

  const chunks = [];
  let loaded = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (total) onProgress?.(Math.min(loaded / total, 0.99));
  }

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  chunks.forEach(chunk => {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  });

  onProgress?.(1);
  return bytes.buffer;
};

const fontBytesCache = new Map();

const fetchFontBytes = (url, onProgress, expectedBytes) => {
  if (fontBytesCache.has(url)) {
    return fontBytesCache.get(url).then(bytes => {
      onProgress?.(1);
      return bytes;
    });
  }

  const request = fetch(url).then(response => {
    if (!response.ok) {
      throw new Error(`Could not load the PDF font (${response.status}).`);
    }
    return readResponseWithProgress(response, onProgress, expectedBytes);
  });
  request.catch(() => fontBytesCache.delete(url));
  fontBytesCache.set(url, request);
  return request;
};

// onProgress receives the overall font download fraction (0–1).
export const embedDseFonts = async (pdf, { includeCjk, loadFontBytes = fetchFontBytes, onProgress }) => {
  const [roman, romanBold, romanItalic, romanBoldItalic, helvetica, helveticaBold] = await Promise.all([
    StandardFonts.TimesRoman,
    StandardFonts.TimesRomanBold,
    StandardFonts.TimesRomanItalic,
    StandardFonts.TimesRomanBoldItalic,
    StandardFonts.Helvetica,
    StandardFonts.HelveticaBold
  ].map(name => pdf.embedFont(name)));

  let cjk = null;

  if (includeCjk) {
    const fontkit = await import('@pdf-lib/fontkit').then(module => module.default || module);
    pdf.registerFontkit(fontkit);

    const keys = ['serif', 'sans', 'sansBold'];
    const totalWeight = keys.reduce((sum, key) => sum + CJK_FONT_APPROX_BYTES[key], 0);
    const fractions = { serif: 0, sans: 0, sansBold: 0 };
    const report = (key, fraction) => {
      fractions[key] = fraction;
      onProgress?.(keys.reduce((sum, k) => sum + fractions[k] * CJK_FONT_APPROX_BYTES[k], 0) / totalWeight);
    };

    const [serifBytes, sansBytes, sansBoldBytes] = await Promise.all(
      keys.map(key => loadFontBytes(DSE_CJK_FONT_URLS[key], fraction => report(key, fraction), CJK_FONT_APPROX_BYTES[key]))
    );

    const [serif, sans, sansBold] = await Promise.all([
      pdf.embedFont(serifBytes, { subset: false }),
      pdf.embedFont(sansBytes, { subset: false }),
      pdf.embedFont(sansBoldBytes, { subset: false })
    ]);

    cjk = { serif, sans, sansBold };
  }

  return {
    serif: { regular: roman, bold: romanBold, italic: romanItalic, boldItalic: romanBoldItalic },
    sans: { regular: helvetica, bold: helveticaBold },
    cjk
  };
};

export const getDsePaperFormat = year => {
  const examYear = Number(year);
  // 2021–24 papers set four questions (choose three); all other years are compulsory.
  const chooseThree = examYear >= 2021 && examYear <= 2024;

  return {
    chooseThree,
    showTopicInstruction: examYear >= 2021,
    newSubQuestionWording: examYear >= 2025,
    paper1Minutes: chooseThree || examYear <= 2017 ? 105 : 120,
    paper2Minutes: examYear <= 2015 ? 75 : 90
  };
};

const PAPER_TIMES = {
  en: {
    105: '8:30 am – 10:15 am (1 hour 45 minutes)',
    120: '8:30 am – 10:30 am (2 hours)',
    75: '11:00 am – 12:15 pm (1 hour 15 minutes)',
    90: '11:00 am – 12:30 pm (1 hour 30 minutes)'
  },
  zh: {
    105: '一小時四十五分鐘完卷（上午八時三十分至上午十時十五分）',
    120: '兩小時完卷（上午八時三十分至上午十時三十分）',
    75: '一小時十五分鐘完卷（上午十一時至下午十二時十五分）',
    90: '一小時三十分鐘完卷（上午十一時至下午十二時三十分）'
  }
};

// ---------- Text layout ----------

const createContext = (fonts, isZh) => ({ fonts, isZh, encodable: new Map() });

const canEncode = (context, font, char) => {
  const key = `${font.name}\u0000${char}`;
  if (!context.encodable.has(key)) {
    let ok = true;
    try {
      font.encodeText(char);
    } catch {
      ok = false;
    }
    context.encodable.set(key, ok);
  }
  return context.encodable.get(key);
};

const isCjkChar = (context, char) =>
  CJK_RE.test(char) || (context.isZh && ZH_PUNCTUATION_RE.test(char));

const resolveGlyph = (context, char, style) => {
  const { fonts } = context;

  if (fonts.cjk && isCjkChar(context, char)) {
    if (style.bold) return { font: fonts.cjk.sansBold, char };
    return { font: style.family === 'sans' ? fonts.cjk.sans : fonts.cjk.serif, char };
  }

  let latin;
  if (style.family === 'sans') {
    latin = style.bold ? fonts.sans.bold : fonts.sans.regular;
  } else if (style.bold && style.italic) {
    latin = fonts.serif.boldItalic;
  } else {
    latin = style.bold ? fonts.serif.bold : style.italic ? fonts.serif.italic : fonts.serif.regular;
  }

  if (canEncode(context, latin, char)) return { font: latin, char };
  if (fonts.cjk) return { font: style.bold ? fonts.cjk.sansBold : fonts.cjk.serif, char };
  return { font: latin, char: '?' };
};

const glyphSize = (style, size) => (style.sup ? size * 0.62 : size);

const charWidth = (context, item, size, spacing = 0) => {
  const { font, char } = resolveGlyph(context, item.ch, item.style);
  return font.widthOfTextAtSize(char, glyphSize(item.style, size)) + spacing;
};

const BASE_STYLE = Object.freeze({ family: 'serif', bold: false, italic: false, sup: false });

const plainChars = (text, style = BASE_STYLE) =>
  Array.from(String(text || '')).map(ch => ({ ch, style }));

// Supports ***bold italic*** and **bold** markers in built-in cover text.
const richChars = (text, base = BASE_STYLE) => {
  const chars = [];
  const pattern = /(\*\*\*|\*\*)(.+?)\1/g;
  let index = 0;
  let match;

  while ((match = pattern.exec(text))) {
    chars.push(...plainChars(text.slice(index, match.index), base));
    chars.push(...plainChars(match[2], { ...base, bold: true, italic: match[1].length === 3 }));
    index = match.index + match[0].length;
  }

  chars.push(...plainChars(text.slice(index), base));
  return chars;
};

// Renders ordinals such as 20th with a superscript suffix, as in the printed papers.
const contentChars = (text, isZh) => {
  if (isZh) return plainChars(text);

  const chars = [];
  const pattern = /(\d)(st|nd|rd|th)\b/g;
  const sup = { ...BASE_STYLE, sup: true };
  let index = 0;
  let match;

  while ((match = pattern.exec(text))) {
    const suffixStart = match.index + 1;
    chars.push(...plainChars(text.slice(index, suffixStart)));
    chars.push(...plainChars(match[2], sup));
    index = suffixStart + match[2].length;
  }

  chars.push(...plainChars(text.slice(index)));
  return chars;
};

const buildUnits = (context, chars) => {
  const units = [];
  let current = null;

  const flush = () => {
    if (current) units.push(current);
    current = null;
  };

  const lastWordUnit = () => {
    const last = units[units.length - 1];
    return last && !last.space ? last : null;
  };

  chars.forEach(item => {
    if (/\s/.test(item.ch)) {
      flush();
      if (units.length && !units[units.length - 1].space) {
        units.push({ space: true, chars: [{ ch: ' ', style: item.style }] });
      }
      return;
    }

    if (LINE_START_FORBIDDEN_RE.test(item.ch)) {
      const target = current || lastWordUnit();
      if (target) {
        target.chars.push(item);
        return;
      }
    }

    if (isCjkChar(context, item.ch)) {
      if (current?.openGlue) {
        current.chars.push(item);
        current.openGlue = LINE_END_FORBIDDEN_RE.test(item.ch);
        if (!current.openGlue) flush();
        return;
      }

      flush();
      current = { chars: [item], openGlue: LINE_END_FORBIDDEN_RE.test(item.ch) };
      if (!current.openGlue) flush();
      return;
    }

    if (current && (current.latin || current.openGlue)) {
      current.chars.push(item);
      current.latin = true;
      current.openGlue = false;
      return;
    }

    flush();
    current = { chars: [item], latin: true };
  });

  flush();
  return units;
};

const unitWidth = (context, unit, size, spacing) =>
  unit.chars.reduce((total, item) => total + charWidth(context, item, size, spacing), 0);

const wrapChars = (context, chars, maxWidth, size, spacing = 0) => {
  const lines = [];
  let line = [];
  let width = 0;
  let pendingSpace = null;

  buildUnits(context, chars).forEach(unit => {
    if (unit.space) {
      if (line.length) pendingSpace = unit;
      return;
    }

    const wordWidth = unitWidth(context, unit, size, spacing);
    const spaceWidth = pendingSpace ? unitWidth(context, pendingSpace, size, spacing) : 0;

    if (line.length && width + spaceWidth + wordWidth > maxWidth) {
      lines.push({ chars: line, width });
      line = [...unit.chars];
      width = wordWidth;
    } else {
      if (pendingSpace) line.push(...pendingSpace.chars);
      line.push(...unit.chars);
      width += spaceWidth + wordWidth;
    }

    pendingSpace = null;
  });

  if (line.length) lines.push({ chars: line, width });
  return lines;
};

const measureChars = (context, chars, size, spacing = 0) =>
  chars.reduce((total, item) => total + charWidth(context, item, size, spacing), 0);

const drawChars = (page, context, chars, x, y, size, spacing = 0, extraAfter = null) => {
  let cursor = x;
  let run = null;

  const flushRun = () => {
    if (!run) return;
    page.drawText(run.text, { x: run.x, y: run.y, size: run.size, font: run.font, color: BLACK });
    run = null;
  };

  chars.forEach((item, index) => {
    const { font, char } = resolveGlyph(context, item.ch, item.style);
    const charSize = glyphSize(item.style, size);
    const charY = item.style.sup ? y + size * 0.36 : y;
    const advance = font.widthOfTextAtSize(char, charSize);
    const extra = spacing + (extraAfter ? extraAfter(index) : 0);

    if (!run || run.font !== font || run.size !== charSize || run.y !== charY) {
      flushRun();
      run = { text: '', x: cursor, y: charY, size: charSize, font };
    }

    run.text += char;
    cursor += advance + extra;
    if (extra) flushRun();
  });

  flushRun();
  return cursor;
};

// Spreads the slack of a wrapped line across word gaps (English) or character gaps (Chinese).
const justification = (context, line, maxWidth, size) => {
  const slack = maxWidth - line.width;
  if (slack <= 0) return null;

  const gaps = [];
  line.chars.forEach((item, index) => {
    if (index === line.chars.length - 1) return;
    const next = line.chars[index + 1];
    const isGap = context.isZh
      ? isCjkChar(context, item.ch) || isCjkChar(context, next.ch) || item.ch === ' '
      : item.ch === ' ';
    if (isGap) gaps.push(index);
  });

  if (!gaps.length) return null;

  const perGap = slack / gaps.length;
  if (perGap > (context.isZh ? size * 0.5 : size * 0.9)) return null;

  const gapSet = new Set(gaps);
  return index => (gapSet.has(index) ? perGap : 0);
};

const drawWrappedLines = (page, context, lines, x, y, { size, leading, maxWidth, justify = true }) => {
  lines.forEach((line, index) => {
    const isLast = index === lines.length - 1;
    const extraAfter = justify && !isLast ? justification(context, line, maxWidth, size) : null;
    drawChars(page, context, line.chars, x, y - index * leading, size, 0, extraAfter);
  });
  return y - lines.length * leading;
};

const drawLine = (page, context, chars, x, y, size, { align = 'left', spacing = 0 } = {}) => {
  const width = measureChars(context, chars, size, spacing) - (spacing && chars.length ? spacing : 0);
  const start = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  drawChars(page, context, chars, start, y, size, spacing);
  return width;
};

const drawText = (page, context, text, x, y, size, style = BASE_STYLE, options = {}) =>
  drawLine(page, context, richChars(text, style), x, y, size, options);

const drawParagraph = (page, context, text, x, y, { size, leading, maxWidth, style = BASE_STYLE }) => {
  const lines = wrapChars(context, richChars(text, style), maxWidth, size);
  return drawWrappedLines(page, context, lines, x, y, { size, leading, maxWidth });
};

// ---------- Cover page ----------

const SANS = Object.freeze({ ...BASE_STYLE, family: 'sans' });
const SANS_BOLD = Object.freeze({ ...SANS, bold: true });

const COVER_INSTRUCTIONS = {
  en: {
    paper1ChooseThree: 'This paper consists of four data-based questions, of which candidates may attempt any **THREE**. The maximum mark for each question is indicated in brackets after each question. It is a guide to the length of answer required, which may vary from one to a few short paragraphs.',
    paper1AllQuestions: 'This paper consists of ***compulsory*** data-based questions. The maximum mark for each question is indicated in brackets after each question. It is a guide to the length of answer required, which may vary from one to a few short paragraphs.',
    subQuestions: 'Where a question is divided into a number of sub-questions, you **MUST** divide your answer into different parts accordingly. You risk mark penalties if you do not do so.',
    paper1AnswerBook: 'Write your answers in the answer book. Start each question (not sub-question) on a new page.',
    topic: 'The topic covered by each question is indicated at the beginning of each question.',
    paper2Questions: 'This paper consists of seven essay-type questions, of which you may attempt any ***two***.',
    paper2AnswerBook: 'Write your answers in the answer book. Start each question on a new page.'
  },
  zh: {
    paper1ChooseThree: '本卷設四題歷史資料題，考生可任擇**三題**作答。每題佔分於題末括號內顯示，用以提示答案所需之篇幅；答案長度可為一小段或若干小段。',
    paper1AllQuestions: '本卷為歷史資料題，**全部**試題均須作答。每題佔分於題末括號內顯示，用以提示答案所需之篇幅；答案長度可為一小段或若干小段。',
    subQuestions: '倘若試題設有分題，考生**必須**相應分部作答，否則可能被扣分。',
    subQuestions2025: '倘若試題設有分題，考生**必須**就相應分題分部作答，否則可能被扣分。',
    paper1AnswerBook: '答案須寫在答題簿內，每題（非指分題）必須另起新頁作答。',
    topic: '每題於題首處標示該題所涵蓋的課題。',
    paper2Questions: '本卷包括七題論述題，考生可任擇**兩題**作答。',
    paper2AnswerBook: '答案須寫在答題簿內，每題必須另起新頁作答。'
  }
};

const getCoverInstructions = (isZh, isPaper1, format) => {
  const text = COVER_INSTRUCTIONS[isZh ? 'zh' : 'en'];

  if (!isPaper1) return [text.paper2Questions, text.paper2AnswerBook];

  return [
    format.chooseThree ? text.paper1ChooseThree : text.paper1AllQuestions,
    format.newSubQuestionWording && text.subQuestions2025 ? text.subQuestions2025 : text.subQuestions,
    text.paper1AnswerBook,
    ...(format.showTopicInstruction ? [text.topic] : [])
  ];
};

const drawCornerMark = (page, context, lines) => {
  const { height } = page.getSize();

  lines.forEach(([text, style], index) => {
    drawText(page, context, text, 30, height - 44 - index * 13.5, 10.5, style);
  });

  page.drawLine({
    start: { x: 14, y: height - 168 },
    end: { x: 168, y: height - 16 },
    thickness: 2.2,
    color: rgb(0.25, 0.25, 0.25)
  });
};

const drawFooterCode = (page, context, text) => {
  drawText(page, context, text, 55, 50, 9);
};

export const drawDseCoverPage = (pdf, fonts, { year, isZh, isPaper1 }) => {
  const page = pdf.addPage();
  const { width, height } = page.getSize();
  const context = createContext(fonts, isZh);
  const format = getDsePaperFormat(year);
  const paperNumber = isPaper1 ? '1' : '2';
  const minutes = isPaper1 ? format.paper1Minutes : format.paper2Minutes;
  const left = 62;
  const textLeft = 90;
  const right = width - 55;

  if (isZh) {
    drawCornerMark(page, context, [
      [`${year}-DSE`, SANS_BOLD],
      ['歷史', SANS_BOLD],
      [`卷${isPaper1 ? '一' : '二'}`, SANS]
    ]);

    drawText(page, context, '香港考試及評核局', width / 2 - 10, height - 80, 12.5, BASE_STYLE, { align: 'center', spacing: 7 });
    drawText(page, context, `${year}年香港中學文憑考試`, width / 2 - 10, height - 101, 12.5, BASE_STYLE, { align: 'center', spacing: 7 });
    drawText(page, context, `歷史\u3000試卷${isPaper1 ? '一' : '二'}`, width / 2, height - 178, 18, SANS_BOLD, { align: 'center', spacing: 1 });
    drawText(page, context, '本試卷必須用中文作答', width / 2, height - 222, 11, BASE_STYLE, { align: 'center' });
    drawText(page, context, PAPER_TIMES.zh[minutes], width / 2, height - 240, 11, BASE_STYLE, { align: 'center' });
    drawText(page, context, '考生須知', left - 7, height - 400, 11, SANS_BOLD);
  } else {
    drawCornerMark(page, context, [
      [`${year}-DSE`, SANS_BOLD],
      ['HIST', SANS_BOLD],
      [`PAPER ${paperNumber}`, SANS]
    ]);

    drawText(page, context, 'HONG KONG EXAMINATIONS AND ASSESSMENT AUTHORITY', width / 2 + 12, height - 80, 11, SANS, { align: 'center', spacing: 0.6 });
    drawText(page, context, `HONG KONG DIPLOMA OF SECONDARY EDUCATION EXAMINATION ${year}`, width / 2 + 12, height - 98, 11, SANS, { align: 'center', spacing: 0.6 });
    drawText(page, context, `HISTORY      PAPER ${paperNumber}`, width / 2, height - 165, 17, SANS_BOLD, { align: 'center' });
    drawText(page, context, PAPER_TIMES.en[minutes], width / 2, height - 210, 10.5, SANS, { align: 'center' });
    drawText(page, context, 'This paper must be answered in English', width / 2, height - 225, 10.5, SANS, { align: 'center' });
    drawText(page, context, 'INSTRUCTIONS', left, height - 400, 10.5, { ...BASE_STYLE, bold: true });
  }

  const size = 10.5;
  const leading = isZh ? 17 : 13.5;
  const itemGap = isZh ? 15 : 12;
  let cursor = height - (isZh ? 426 : 424);

  getCoverInstructions(isZh, isPaper1, format).forEach((instruction, index) => {
    drawText(page, context, `${index + 1}.`, isZh ? left - 7 : left, cursor, size);
    cursor = drawParagraph(page, context, instruction, isZh ? textLeft - 4 : textLeft, cursor, {
      size,
      leading,
      maxWidth: right - textLeft
    }) - itemGap;
  });

  if (isZh) {
    const copyrightLines = ['©香港考試及評核局\u3000\u3000保留版權', 'Hong Kong Examinations and Assessment Authority', `All Rights Reserved ${year}`];
    copyrightLines.forEach((line, index) => drawText(page, context, line, left - 7, 112 - index * 12.5, 9.5, SANS));

    page.drawRectangle({ x: width - 160, y: 86, width: 100, height: 36, borderColor: BLACK, borderWidth: 0.8 });
    drawText(page, context, '考試結束前不可', width - 110, 107, 10.5, BASE_STYLE, { align: 'center' });
    drawText(page, context, '將試卷攜離試場', width - 110, 93, 10.5, BASE_STYLE, { align: 'center' });
  } else {
    page.drawRectangle({ x: width - 228, y: 100, width: 166, height: 36, borderColor: BLACK, borderWidth: 0.8 });
    drawText(page, context, 'Not to be taken away before the', width - 145, 122, 10, SANS, { align: 'center' });
    drawText(page, context, 'end of the examination session', width - 145, 109, 10, SANS, { align: 'center' });
  }

  drawFooterCode(page, context, `${year}-DSE-HIST ${paperNumber}–1`);
  return page;
};

// ---------- Paper 2 question pages ----------

const SUB_ITEM_RE = /^[(（]\s*((?:i{1,3}|iv|vi{0,3}|ix|x)|[a-h])\s*[)）]\s*/i;
const TRAILING_MARKS_RE = /\s*[(（]\s*\d+\s*(?:marks?|分)\s*[)）]\s*$/i;

const normaliseParagraph = (text, isZh) => {
  let value = String(text).replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
  if (isZh) value = value.replace(/([^\p{ASCII}])\s+(?=[^\p{ASCII}])/gu, '$1');
  return value.replace(TRAILING_MARKS_RE, '').trim();
};

export const parsePaper2Question = (content, isZh) => {
  let text = String(content || '').replace(/\r\n?/g, '\n').replace(/\\n/g, '\n');

  // Put inline option lists such as "... (i) ASEAN ... (ii) UN ..." on their own lines.
  if (/[(（]\s*i\s*[)）]/i.test(text) && /[(（]\s*ii\s*[)）]/i.test(text)) {
    text = text.replace(/[ \t]+(?=[(（]\s*(?:i{1,3}|iv|v)\s*[)）])/gi, '\n');
  }

  const main = [];
  const subItems = [];

  text.split('\n').forEach(rawLine => {
    const match = rawLine.trim().match(SUB_ITEM_RE);

    if (match) {
      const body = normaliseParagraph(rawLine.trim().slice(match[0].length), isZh);
      subItems.push({ label: `(${match[1].toLowerCase()})`, text: body });
      return;
    }

    const paragraph = normaliseParagraph(rawLine, isZh);
    if (!paragraph) return;

    if (subItems.length) {
      const last = subItems[subItems.length - 1];
      last.text = `${last.text}${isZh ? '' : ' '}${paragraph}`;
    } else {
      main.push(paragraph);
    }
  });

  return { main, subItems };
};

export const drawDsePaper2Questions = (pdf, fonts, { year, isZh, questions }) => {
  const context = createContext(fonts, isZh);
  const firstPage = pdf.addPage();
  const { width, height } = firstPage.getSize();
  const size = isZh ? 11 : 11.5;
  const leading = isZh ? 18 : 14.5;
  const numberX = 63;
  const textX = 91;
  const subTextX = textX + 34;
  const right = width - 50;
  const bottom = 95;
  const paragraphGap = 4;
  const subItemGap = 10;
  const marksChars = plainChars(isZh ? '(25 分)' : '(25 marks)');
  const marksWidth = measureChars(context, marksChars, size);
  const pages = [firstPage];

  const blocks = [...questions]
    .sort((a, b) => String(a.label).localeCompare(String(b.label), undefined, { numeric: true }))
    .map(question => {
      const label = `${String(question.label || '').trim().replace(/^Q\s*/i, '')}.`;
      const content = isZh ? (question.contentChi || question.content || '') : (question.content || '');
      const { main, subItems } = parsePaper2Question(content, isZh);

      const mainLines = main.map(paragraph => wrapChars(context, contentChars(paragraph, isZh), right - textX, size));
      const lastLine = mainLines.flat().at(-1);
      const marksOnOwnLine = !lastLine || lastLine.width + 14 + marksWidth > right - textX;
      const subLines = subItems.map(item => ({
        label: item.label,
        lines: wrapChars(context, contentChars(item.text, isZh), right - subTextX, size)
      }));

      const lineCount = mainLines.reduce((total, lines) => total + lines.length, 0) + (marksOnOwnLine ? 1 : 0);
      const height =
        lineCount * leading +
        Math.max(mainLines.length - 1, 0) * paragraphGap +
        subLines.reduce((total, item) => total + subItemGap + Math.max(item.lines.length, 1) * leading, 0);

      return { label, mainLines, marksOnOwnLine, subLines, height };
    });

  const firstY = height - 130;
  const continuedY = height - 80;
  const endBlockHeight = 46;
  const totalHeight = blocks.reduce((total, block) => total + block.height, 0);
  const roomyGap = isZh ? 31 : 34;
  const questionGap = totalHeight + roomyGap * (blocks.length - 1) + endBlockHeight <= firstY - bottom
    ? roomyGap
    : 18;

  drawText(firstPage, context, isZh ? '選答**兩題**。' : 'Answer any ***two*** questions.', textX - 28, height - 75, size);

  let page = firstPage;
  let cursor = firstY;

  const ensureRoom = needed => {
    if (cursor - needed + leading >= bottom) return;
    page = pdf.addPage();
    pages.push(page);
    cursor = continuedY;
  };

  blocks.forEach((block, blockIndex) => {
    if (blockIndex > 0) cursor -= questionGap;
    ensureRoom(block.height);

    drawText(page, context, block.label, numberX, cursor, size);

    block.mainLines.forEach((lines, paragraphIndex) => {
      if (paragraphIndex > 0) cursor -= paragraphGap;
      cursor = drawWrappedLines(page, context, lines, textX, cursor, { size, leading, maxWidth: right - textX });
    });

    if (block.marksOnOwnLine) cursor -= leading;
    drawLine(page, context, marksChars, right, cursor + leading, size, { align: 'right' });

    block.subLines.forEach(item => {
      cursor -= subItemGap;
      drawText(page, context, item.label, textX, cursor, size);
      cursor = item.lines.length
        ? drawWrappedLines(page, context, item.lines, subTextX, cursor, { size, leading, maxWidth: right - subTextX })
        : cursor - leading;
    });
  });

  cursor -= 34;
  ensureRoom(endBlockHeight - 34);
  if (isZh) {
    drawText(page, context, '試卷完', width / 2, cursor, size, { ...BASE_STYLE, bold: true }, { align: 'center', spacing: 9 });
  } else {
    drawText(page, context, 'END OF PAPER', width / 2, cursor, size - 0.5, { ...BASE_STYLE, bold: true }, { align: 'center' });
  }

  pages.forEach((questionPage, index) => {
    drawFooterCode(questionPage, context, `${year}-DSE-HIST 2–${index + 2}`);
  });

  return pages;
};
