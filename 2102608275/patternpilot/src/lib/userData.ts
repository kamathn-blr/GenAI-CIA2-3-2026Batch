import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ALLOWED_LANGUAGES, type DesignPattern, type SupportedLanguage } from '../../shared/patterns';
import { db, handleFirestoreError, OperationType } from './firebase';

// Limits synced verbatim with firebase-blueprint.json and firestore.rules
export const BLUEPRINT_LIMITS = {
  DISPLAY_NAME: 120,
  EMAIL: 254,
  PHOTO_URL: 500,
  TITLE: 120,
  INPUT_TEXT: 6000,
  RESULT_SUMMARY: 1500,
  PATTERN_NAME: 100,
  CATEGORY: 40,
  WHY: 3000,
  BEGINNER_TIP: 600,
  OUTPUT_CODE: 12000,
  MERMAID: 4000,
  STRING_LIST_MAX: 12,
  STRING_LIST_ITEM: 300,
  RECOMMENDATIONS_MAX: 5,
  ISSUES_MAX: 12,
  BOOKMARK_NAME: 80,
} as const;

export type AnalysisKind = 'identify' | 'recommend' | 'antipatterns' | 'refactor';

export interface SavedRecommendationItem {
  pattern: string;
  category: string;
  fitScore: number;
  whyItFits: string;
  whenNotToUse: string;
  exampleCode: string;
}

export interface SavedAntiPatternIssue {
  name: string;
  severity: 'low' | 'medium' | 'high';
  explanation: string;
  fixHint: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  preferredLanguage: SupportedLanguage;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AnalysisRecord {
  id: string;
  ownerId: string;
  kind: AnalysisKind;
  title: string;
  language: SupportedLanguage;
  inputText: string;
  resultSummary: string;
  resultPattern?: string;
  resultCategory?: string;
  confidence?: number;
  why?: string;
  beginnerTip?: string;
  outputCode?: string;
  mermaid?: string;
  keyClues?: string[];
  recommendations?: SavedRecommendationItem[];
  issues?: SavedAntiPatternIssue[];
  createdAt?: Timestamp;
}

export interface NewAnalysisInput {
  kind: AnalysisKind;
  title: string;
  language: SupportedLanguage;
  inputText: string;
  resultSummary: string;
  resultPattern?: string;
  resultCategory?: string;
  confidence?: number;
  why?: string;
  beginnerTip?: string;
  outputCode?: string;
  mermaid?: string;
  keyClues?: string[];
  recommendations?: SavedRecommendationItem[];
  issues?: SavedAntiPatternIssue[];
}

export interface PatternBookmark {
  patternId: string;
  patternName: string;
  category: 'Creational' | 'Structural' | 'Behavioral';
  ownerId: string;
  createdAt?: Timestamp;
}

function clampStr(value: string | undefined | null, max: number): string {
  if (!value) return '';
  return value.length > max ? value.slice(0, max) : value;
}

function normalizeLanguage(lang: unknown): SupportedLanguage {
  if (typeof lang === 'string' && (ALLOWED_LANGUAGES as readonly string[]).includes(lang)) {
    return lang as SupportedLanguage;
  }
  return 'Python';
}

function clampConfidence(val: number | undefined): number | undefined {
  if (typeof val !== 'number' || Number.isNaN(val)) return undefined;
  return Math.max(0, Math.min(100, Math.round(val)));
}

function timestampToMillis(ts?: Timestamp): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return 0;
}

export async function ensureUserProfile(
  user: User,
  preferredDisplayName?: string
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const explicitName = preferredDisplayName?.trim() || user.displayName?.trim() || '';
  const fallbackName = explicitName || user.email?.split('@')[0] || 'Student';
  const clampedDisplayName = clampStr(fallbackName, BLUEPRINT_LIMITS.DISPLAY_NAME);
  const email = clampStr(user.email || '', BLUEPRINT_LIMITS.EMAIL);
  const photoURL = user.photoURL ? clampStr(user.photoURL, BLUEPRINT_LIMITS.PHOTO_URL) : undefined;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: clampedDisplayName,
        email,
        preferredLanguage: 'Python',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) {
        payload.photoURL = photoURL;
      }
      await setDoc(ref, payload);
      return {
        uid: user.uid,
        displayName: clampedDisplayName,
        email,
        photoURL,
        preferredLanguage: 'Python',
      };
    }

    const existing = snap.data() as Partial<UserProfile>;
    const preferredLanguage = normalizeLanguage(existing.preferredLanguage);
    const resolvedDisplayName = clampStr(
      explicitName || existing.displayName || fallbackName,
      BLUEPRINT_LIMITS.DISPLAY_NAME
    );
    const updatePayload: Record<string, unknown> = {
      displayName: resolvedDisplayName,
      email,
      preferredLanguage,
      updatedAt: serverTimestamp(),
    };
    if (photoURL) {
      updatePayload.photoURL = photoURL;
    }

    const needsSync =
      existing.displayName !== resolvedDisplayName ||
      existing.email !== email ||
      (photoURL && existing.photoURL !== photoURL);

    if (needsSync) {
      await updateDoc(ref, updatePayload);
    }

    return {
      uid: user.uid,
      displayName: resolvedDisplayName,
      email,
      photoURL: photoURL ?? existing.photoURL,
      preferredLanguage,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferredLanguage(
  uid: string,
  language: SupportedLanguage
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      preferredLanguage: normalizeLanguage(language),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAnalysisRecord(
  uid: string,
  input: NewAnalysisInput
): Promise<AnalysisRecord> {
  const path = `users/${uid}/analyses`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    kind: input.kind,
    title: clampStr(input.title.trim() || 'Analysis', BLUEPRINT_LIMITS.TITLE),
    language: normalizeLanguage(input.language),
    inputText: clampStr(input.inputText.trim() || ' ', BLUEPRINT_LIMITS.INPUT_TEXT),
    resultSummary: clampStr(input.resultSummary.trim() || 'Analysis saved.', BLUEPRINT_LIMITS.RESULT_SUMMARY),
    createdAt: serverTimestamp(),
  };

  if (input.resultPattern) {
    payload.resultPattern = clampStr(input.resultPattern, BLUEPRINT_LIMITS.PATTERN_NAME);
  }
  if (input.resultCategory) {
    payload.resultCategory = clampStr(input.resultCategory, BLUEPRINT_LIMITS.CATEGORY);
  }
  const conf = clampConfidence(input.confidence);
  if (conf !== undefined) {
    payload.confidence = conf;
  }
  if (input.why) {
    payload.why = clampStr(input.why, BLUEPRINT_LIMITS.WHY);
  }
  if (input.beginnerTip) {
    payload.beginnerTip = clampStr(input.beginnerTip, BLUEPRINT_LIMITS.BEGINNER_TIP);
  }
  if (input.outputCode) {
    payload.outputCode = clampStr(input.outputCode, BLUEPRINT_LIMITS.OUTPUT_CODE);
  }
  if (input.mermaid) {
    payload.mermaid = clampStr(input.mermaid, BLUEPRINT_LIMITS.MERMAID);
  }
  if (input.keyClues && input.keyClues.length > 0) {
    payload.keyClues = input.keyClues
      .slice(0, BLUEPRINT_LIMITS.STRING_LIST_MAX)
      .map((item) => clampStr(String(item), BLUEPRINT_LIMITS.STRING_LIST_ITEM));
  }
  if (input.recommendations && input.recommendations.length > 0) {
    payload.recommendations = input.recommendations
      .slice(0, BLUEPRINT_LIMITS.RECOMMENDATIONS_MAX)
      .map((rec) => ({
        pattern: clampStr(rec.pattern, BLUEPRINT_LIMITS.PATTERN_NAME),
        category: clampStr(rec.category, BLUEPRINT_LIMITS.CATEGORY),
        fitScore: clampConfidence(rec.fitScore) ?? 0,
        whyItFits: clampStr(rec.whyItFits, BLUEPRINT_LIMITS.WHY),
        whenNotToUse: clampStr(rec.whenNotToUse, BLUEPRINT_LIMITS.WHY),
        exampleCode: clampStr(rec.exampleCode, BLUEPRINT_LIMITS.OUTPUT_CODE),
      }));
  }
  if (input.issues && input.issues.length > 0) {
    payload.issues = input.issues.slice(0, BLUEPRINT_LIMITS.ISSUES_MAX).map((issue) => ({
      name: clampStr(issue.name, BLUEPRINT_LIMITS.TITLE),
      severity:
        issue.severity === 'low' || issue.severity === 'medium' || issue.severity === 'high'
          ? issue.severity
          : 'medium',
      explanation: clampStr(issue.explanation, BLUEPRINT_LIMITS.RESULT_SUMMARY),
      fixHint: clampStr(issue.fixHint, BLUEPRINT_LIMITS.BEGINNER_TIP),
    }));
  }

  try {
    const colRef = collection(db, 'users', uid, 'analyses');
    const docRef = await addDoc(colRef, payload);
    return {
      id: docRef.id,
      ownerId: uid,
      kind: payload.kind as AnalysisKind,
      title: payload.title as string,
      language: payload.language as SupportedLanguage,
      inputText: payload.inputText as string,
      resultSummary: payload.resultSummary as string,
      resultPattern: payload.resultPattern as string | undefined,
      resultCategory: payload.resultCategory as string | undefined,
      confidence: payload.confidence as number | undefined,
      why: payload.why as string | undefined,
      beginnerTip: payload.beginnerTip as string | undefined,
      outputCode: payload.outputCode as string | undefined,
      mermaid: payload.mermaid as string | undefined,
      keyClues: payload.keyClues as string[] | undefined,
      recommendations: payload.recommendations as SavedRecommendationItem[] | undefined,
      issues: payload.issues as SavedAntiPatternIssue[] | undefined,
      createdAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserAnalyses(uid: string): Promise<AnalysisRecord[]> {
  const path = `users/${uid}/analyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'analyses'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: AnalysisRecord[] = snap.docs.map((d) => ({
      ...(d.data() as Omit<AnalysisRecord, 'id'>),
      id: d.id,
    }));
    items.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteUserAnalysis(uid: string, analysisId: string): Promise<void> {
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'analyses', analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserBookmarks(uid: string): Promise<PatternBookmark[]> {
  const path = `users/${uid}/bookmarks`;
  try {
    const q = query(
      collection(db, 'users', uid, 'bookmarks'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PatternBookmark);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setPatternBookmark(
  uid: string,
  pattern: Pick<DesignPattern, 'id' | 'name' | 'category'>,
  bookmarked: boolean
): Promise<void> {
  const path = `users/${uid}/bookmarks/${pattern.id}`;
  const ref = doc(db, 'users', uid, 'bookmarks', pattern.id);
  try {
    if (bookmarked) {
      await setDoc(ref, {
        ownerId: uid,
        patternId: pattern.id,
        patternName: clampStr(pattern.name, BLUEPRINT_LIMITS.BOOKMARK_NAME),
        category: pattern.category,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      bookmarked ? OperationType.CREATE : OperationType.DELETE,
      path
    );
  }
}
