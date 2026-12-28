import { createTrialStore } from '../trialStore.js';
import { initialHospital } from './hospitalModel.js';

export const hospitalStore = createTrialStore('trialHome.hospital.v1', initialHospital, value => (value?.version === 1 ? value : null));
