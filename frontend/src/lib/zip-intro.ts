export type LegalDoc = 'terms' | 'privacy' | 'credits';

/** Opens Zip's intro again. The menu-bar menu sends the same event. */
export const showIntro = () => window.dispatchEvent(new CustomEvent('zip-intro'));
/** Opens the terms, privacy policy or credits on top of everything. */
export const showLegal = (doc: LegalDoc) => window.dispatchEvent(new CustomEvent<LegalDoc>('zip-legal', { detail: doc }));
