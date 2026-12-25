import { createContext, useContext } from "react";

/**
 * draft, language, selection: { sectionId, id, field } | null
 * edit(update, group?), patch(draft, place, patch), insert(kind, place?), focusPlace(place, caret?),
 * select(place), notify(message, canUndo?), plus what each paper adds in PageEditor's "extra".
 */
export const PaperContext = createContext(null);
export const usePaper = () => useContext(PaperContext);

export const placeKey = ({ id, field }) => `${id}:${field}`;
