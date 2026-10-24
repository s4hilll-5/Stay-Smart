import { firebaseEnabled } from '../lib/firebase';
import type { Backend } from './backend';
import { firebaseBackend } from './firebaseBackend';
import { localBackend } from './localBackend';

export const api: Backend = firebaseEnabled ? firebaseBackend : localBackend;
export const isDemo = !firebaseEnabled;
export { localBackend };
export { friendlyError } from './backend';
export type { NewBooking } from './backend';
