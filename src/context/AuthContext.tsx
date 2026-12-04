import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  DEFAULT_INSTITUTION_ID,
  isRegistrarEmail,
} from '../lib/constants';
import type { StudentProfile } from '../types';

export interface StudentSignUpInput {
  name: string;
  studentId: string;
  course: string;
  yearLevel: string;
  email: string;
  password: string;
  institutionId?: string;
  requiredEmailDomain?: string;
}

interface AuthContextValue {
  user: User | null;
  studentProfile: StudentProfile | null;
  emailVerified: boolean;
  isRegistrar: boolean;
  loading: boolean;
  signIn: (
    email: string,
    password: string,
    expectedRole?: 'student' | 'registrar',
    requiredEmailDomain?: string
  ) => Promise<void>;
  signUpStudent: (input: StudentSignUpInput) => Promise<void>;
  signUpRegistrar: (email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setEmailVerified(false);
        setStudentProfile(null);
        setLoading(false);
        return;
      }

      setUser(firebaseUser);
      setEmailVerified(true);

      if (isRegistrarEmail(firebaseUser.email)) {
        setStudentProfile(null);
        setLoading(false);
        return;
      }

      const profileRef = doc(db, 'students', firebaseUser.uid);
      unsubscribeProfile = onSnapshot(
        profileRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            const created =
              data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
            setStudentProfile({
              uid: snapshot.id,
              institutionId: String(data.institutionId ?? DEFAULT_INSTITUTION_ID),
              name: String(data.name ?? ''),
              studentId: String(data.studentId ?? ''),
              course: String(data.course ?? ''),
              yearLevel: String(data.yearLevel ?? ''),
              email: String(data.email ?? firebaseUser.email ?? ''),
              verified: Boolean(data.verified),
              createdAt: created,
            });
          } else {
            setStudentProfile(null);
          }
          setLoading(false);
        },
        () => {
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  async function signIn(
    email: string,
    password: string,
    expectedRole?: 'student' | 'registrar'
  ): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmailFormat(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (expectedRole === 'registrar' && !isRegistrarEmail(normalizedEmail)) {
      throw new Error(
        'This account is not authorized for Registrar Administration. Use the Student Portal at /student instead.'
      );
    }
    if (expectedRole === 'student' && isRegistrarEmail(normalizedEmail)) {
      throw new Error(
        'This is a Registrar staff account. Sign in at Registrar Administration (/registrar) instead.'
      );
    }
    await signInWithEmailAndPassword(auth, normalizedEmail, password);
  }

  async function signUpRegistrar(email: string, password: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isRegistrarEmail(normalizedEmail)) {
      throw new Error(
        'Only authorized registrar addresses (registrar@university.edu.ph or admin@university.edu.ph) can register here.'
      );
    }
    const credential = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password
    );
    await updateProfile(credential.user, { displayName: 'Registrar Staff' });
  }

  async function signUpStudent(input: StudentSignUpInput): Promise<void> {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (!isValidEmailFormat(normalizedEmail)) {
      throw new Error('Enter a valid personal or institutional email address.');
    }

    if (isRegistrarEmail(normalizedEmail)) {
      throw new Error(
        'Registrar staff accounts must be set up at /registrar, not the Student Portal.'
      );
    }

    const name = input.name.trim();
    const studentId = input.studentId.trim().toUpperCase();
    const course = input.course.trim();
    const yearLevel = input.yearLevel.trim();

    if (!name || !studentId || !course || !yearLevel) {
      throw new Error('All student profile fields are required.');
    }

    const credential = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      input.password
    );

    await updateProfile(credential.user, { displayName: name });

    await setDoc(doc(db, 'students', credential.user.uid), {
      institutionId: input.institutionId || DEFAULT_INSTITUTION_ID,
      name,
      studentId,
      course,
      yearLevel,
      email: normalizedEmail,
      verified: false,
      createdAt: serverTimestamp(),
    });
  }

  async function resendVerificationEmail(): Promise<void> {
    if (!auth.currentUser) {
      throw new Error('No signed-in user found.');
    }
    await sendEmailVerification(auth.currentUser);
  }

  async function refreshEmailVerification(): Promise<boolean> {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const verified = Boolean(auth.currentUser.emailVerified);
    setEmailVerified(verified);
    if (verified) {
      // Force refresh ID token so Firestore rules see email_verified == true immediately
      await auth.currentUser.getIdToken(true);
    }
    return verified;
  }

  async function signOut(): Promise<void> {
    await firebaseSignOut(auth);
  }

  const isRegistrar = isRegistrarEmail(user?.email);

  return (
    <AuthContext.Provider
      value={{
        user,
        studentProfile,
        emailVerified,
        isRegistrar,
        loading,
        signIn,
        signUpStudent,
        signUpRegistrar,
        resendVerificationEmail,
        refreshEmailVerification,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
