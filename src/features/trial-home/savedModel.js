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
