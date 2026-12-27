// Resolves saved IDs against the server-permitted catalogue only, exactly as
// the classic Saved List page does, so saved IDs never grant access.
export function resolveSaved(idList, archives) {
  const results = [];

  [...new Set(Array.isArray(idList) ? idList : [])].forEach(id => {
    if (typeof id !== 'string') return;

    const parent = archives.find(archive => archive.id === id);
    if (parent) {
      results.push({ ...parent, uniqueId: id });
      return;
    }

    for (const candidate of archives) {
      const child = (candidate.subQuestions || []).find(question => `${candidate.id}_${question.id}` === id);
      if (child) {
        results.push({ ...candidate, specificChild: child, uniqueId: id });
        break;
      }
    }
  });

  return results;
}

export function savedFolders(progress, kind) {
  const raw = kind === 'favourites' ? progress.favouriteFolders : progress.doneFolders;
  return Array.isArray(raw) ? raw.filter(folder => folder && Array.isArray(folder.items)) : [];
}

// Groups files into their folder, or "loose" when they are in none.
export function groupByFolder(items, folders) {
  const groups = folders.map(folder => ({
    id: folder.id,
    name: folder.name,
    items: items.filter(item => folder.items.includes(item.uniqueId))
  }));
  const loose = items.filter(item => !folders.some(folder => folder.items.includes(item.uniqueId)));
  return { groups, loose };
}

export function openArchiveUrl(item) {
  return `/?search=${encodeURIComponent(item.title || '')}&viewId=${encodeURIComponent(item.uniqueId)}`;
}

// One DSE sitting: Paper 1 Q1–Q4 records and Paper 2 essay Q1–Q7, from the
// permitted catalogue only. Missing or locked questions are left empty.
export function dsePaper(archives, year) {
  const records = archives.filter(item =>
    item.origin === 'DSE Pastpaper' && String(item.year) === String(year)
  );

  const dbq = [1, 2, 3, 4].map(number => {
    const record = records.find(item => {
      if (item.paperType !== 'Paper 1 (DBQ)') return false;
      const saved = String(item.questionNumber || '').trim();
      const fromTitle = String(item.title || '').match(/\bQ\s*([1-4])\b/i)?.[1];
      return (/^[1-4]$/.test(saved) ? saved : fromTitle) === String(number);
    });
    return { number, item: record ? { ...record, uniqueId: record.id } : null };
  });

  const essay = [1, 2, 3, 4, 5, 6, 7].map(number => {
    for (const record of records.filter(item => item.paperType === 'Paper 2 (Essay)')) {
      const child = (record.subQuestions || []).find(question =>
        String(question.label || '').trim().replace(/^Q\s*/i, '') === String(number)
      );
      if (child) {
        return { number, item: { ...record, specificChild: child, uniqueId: `${record.id}_${child.id}` } };
      }
    }
    return { number, item: null };
  });

  return { dbq, essay };
}
