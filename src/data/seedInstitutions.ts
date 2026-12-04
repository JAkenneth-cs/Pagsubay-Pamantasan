import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { InstitutionConfig } from '../types';

export const SEED_INSTITUTIONS: Record<string, InstitutionConfig> = {
  'usp-cebu': {
    id: 'usp-cebu',
    name: 'University of Southern Philippines Foundation',
    slug: 'usp-cebu',
    emailDomain: 'uspf.edu.ph',
    primaryColor: '#1E3A5F',
    documentTypes: [
      'TOR',
      'COR',
      'Diploma',
      'Good Moral',
      'Honorable Dismissal',
      'Certificate of Enrollment',
      'Certificate of Graduation',
      'Certificate of Grades',
      'CAV',
      'Certification',
    ],
  },
  'del-norte-college': {
    id: 'del-norte-college',
    name: 'Del Norte College',
    slug: 'del-norte-college',
    emailDomain: 'delnorte.edu.ph',
    primaryColor: '#24563C',
    documentTypes: [
      'TOR',
      'COR',
      'Certificate of Enrollment',
      'Good Moral',
      'Transfer Credentials',
      'Diploma',
    ],
  },
};

export const DEFAULT_INSTITUTION: InstitutionConfig = SEED_INSTITUTIONS['usp-cebu'];

let seedAttempted = false;

/**
 * Ensures both demo institutions (`usp-cebu` and `del-norte-college`) exist in Firestore.
 * Safe to call repeatedly; creates only missing records.
 */
export async function ensureDemoInstitutionsSeeded(): Promise<void> {
  if (seedAttempted) return;
  seedAttempted = true;

  await Promise.all(
    Object.values(SEED_INSTITUTIONS).map(async (inst) => {
      try {
        const ref = doc(db, 'institutions', inst.slug);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            name: inst.name,
            slug: inst.slug,
            emailDomain: inst.emailDomain,
            primaryColor: inst.primaryColor,
            documentTypes: inst.documentTypes,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking fallback — local defaults remain active
      }
    })
  );
}
