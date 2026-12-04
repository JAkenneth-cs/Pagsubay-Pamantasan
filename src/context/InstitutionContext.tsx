import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_INSTITUTION,
  SEED_INSTITUTIONS,
  ensureDemoInstitutionsSeeded,
} from '../data/seedInstitutions';
import type { InstitutionConfig } from '../types';

interface InstitutionContextValue {
  institution: InstitutionConfig;
  loading: boolean;
  notFound: boolean;
}

const InstitutionContext = createContext<InstitutionContextValue>({
  institution: DEFAULT_INSTITUTION,
  loading: false,
  notFound: false,
});

function darkenHex(hex: string, amount = 0.16): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#162C49';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

export function InstitutionProvider({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const initialFallback = SEED_INSTITUTIONS[slug] ?? DEFAULT_INSTITUTION;
  const [institution, setInstitution] = useState<InstitutionConfig>(initialFallback);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    ensureDemoInstitutionsSeeded();
  }, []);

  useEffect(() => {
    const fallback = SEED_INSTITUTIONS[slug];
    if (fallback) {
      setInstitution(fallback);
    }
    setLoading(true);
    setNotFound(false);

    const ref = doc(db, 'institutions', slug);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const primaryColor =
            typeof data.primaryColor === 'string' &&
            data.primaryColor.startsWith('#')
              ? data.primaryColor
              : '#1E3A5F';
          const docTypes =
            Array.isArray(data.documentTypes) && data.documentTypes.length > 0
              ? data.documentTypes.map((t) => String(t))
              : DEFAULT_INSTITUTION.documentTypes;

          setInstitution({
            id: snap.id,
            name: String(data.name ?? slug),
            slug: String(data.slug ?? slug),
            emailDomain: String(data.emailDomain ?? 'uspf.edu.ph').replace(/^@/, ''),
            logoUrl: data.logoUrl ? String(data.logoUrl) : undefined,
            primaryColor,
            documentTypes: docTypes,
            createdAt:
              data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null,
          });
          setNotFound(false);
        } else if (fallback) {
          setInstitution(fallback);
          setNotFound(false);
        } else {
          setInstitution(DEFAULT_INSTITUTION);
          setNotFound(true);
        }
        setLoading(false);
      },
      () => {
        setInstitution(fallback ?? DEFAULT_INSTITUTION);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [slug]);

  // Apply dynamic institution primaryColor to CSS custom properties
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--color-navy', institution.primaryColor);
    root.style.setProperty('--color-navy-hover', darkenHex(institution.primaryColor));
  }, [institution.primaryColor]);

  return (
    <InstitutionContext.Provider value={{ institution, loading, notFound }}>
      {children}
    </InstitutionContext.Provider>
  );
}

export function useInstitution(): InstitutionContextValue {
  return useContext(InstitutionContext);
}
