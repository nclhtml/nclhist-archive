import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase.js';

export function asArray(value) {
    return Array.isArray(value) ? value : value ? [value] : [];
}

const DEFAULT_TIERS = [
    ...Array.from({ length: 10 }, (_, index) => ({
        id: String(10 - index),
        name: `Tier ${10 - index}`
    })),
    { id: 'dse_view', name: 'DSE View Only (Shadow Tier)' }
];

// Existing archive tags, collected the same way as the main archive editor.
export function collectArchiveTags(archives) {
    const topic = new Set();
    const sourceType = new Set();
    const questionType = {
        'Paper 1 (DBQ)': new Set(),
        'Paper 2 (Essay)': new Set()
    };

    const add = (set, values) => asArray(values).forEach(value => {
        const tag = String(value || '').trim();
        if (tag) set.add(tag);
    });

    archives.forEach(archive => {
        add(topic, archive?.topic);

        (archive?.subQuestions || []).forEach(child => {
            add(topic, child.topic);
            add(sourceType, child.sourceType);

            if (questionType[archive.paperType]) {
                add(questionType[archive.paperType], child.questionType);
            }
        });
    });

    const sorted = set => [...set].sort((a, b) => a.localeCompare(b));

    return {
        topic: sorted(topic),
        sourceType: sorted(sourceType),
        questionType: {
            'Paper 1 (DBQ)': sorted(questionType['Paper 1 (DBQ)']),
            'Paper 2 (Essay)': sorted(questionType['Paper 2 (Essay)'])
        }
    };
}

// Same tier list (and names) as the main archive editor.
export function useArchiveTiers() {
    const [tiers, setTiers] = useState(DEFAULT_TIERS);

    useEffect(() => {
        let cancelled = false;

        getDoc(doc(db, 'system_settings', 'config'))
            .then(snapshot => {
                const loaded = snapshot.data()?.tiers;

                if (!cancelled && Array.isArray(loaded) && loaded.length) {
                    setTiers([
                        ...loaded,
                        ...(loaded.some(tier => tier.id === 'dse_view')
                            ? []
                            : [{ id: 'dse_view', name: 'DSE View Only (Shadow Tier)' }])
                    ]);
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, []);

    return tiers;
}
