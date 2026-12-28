import { createTrialStore } from '../trialStore.js';
import { initialFronts } from './frontModel.js';

export const frontStore = createTrialStore('trialHome.fronts.v1', initialFronts, value => (value?.version === 1 ? value : null));
