/** Sheets start only where the Word file is told to start a page. */
export function splitSheets(flow) {
  const sheets = [];
  for (const item of flow) {
    if (!sheets.length || item.breakBefore) sheets.push([]);
    sheets.at(-1).push(item);
  }
  return sheets;
}

/**
 * Where Word would probably start each new page.
 * blocks: { height, keepNext, screen }, where screen is the height of buttons that do not print.
 * A heading stays with the item after it, as keep-with-next does in Word.
 *
 * breaks: { index, page, space } before blocks[index], with the page that ends there
 * and the white space left on it. pages and space describe the last page.
 */
export function layoutPages(blocks, pageHeight) {
  const breaks = [];
  let page = 1;
  let used = 0;
  let screen = 0;
  const spaceLeft = printed => Math.max(0, pageHeight - printed - screen);
  blocks.forEach((block, index) => {
    if (used && used + block.height > pageHeight) {
      const previous = breaks.at(-1)?.index ?? 0;
      let start = index;
      while (start - 1 > previous && blocks[start - 1].keepNext) start -= 1;
      const moved = blocks.slice(start, index).reduce((sum, item) => sum + item.height, 0);
      breaks.push({ index: start, page, space: spaceLeft(used - moved) });
      page += 1;
      used = moved;
      screen = 0;
    }
    used += block.height;
    screen += block.screen ?? 0;
    // One item can be longer than a page.
    while (used > pageHeight) {
      used -= pageHeight;
      page += 1;
    }
  });
  return { breaks, pages: page, space: spaceLeft(used) };
}
