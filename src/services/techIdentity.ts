import AsyncStorage from '@react-native-async-storage/async-storage';

export type TechIdentity = {
  authorId: string;
  authorName: string;
};

const TECH_IDENTITY_KEY = 'fleet-lens:tech-identity';

function createAuthorId(): string {
  return `tech-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEFAULT_DISPLAY_NAME = 'Mateo';

export const DEFAULT_TECH_IDENTITY: TechIdentity = {
  authorId: 'tech-local',
  authorName: DEFAULT_DISPLAY_NAME,
};

function normalizeIdentity(raw: unknown): TechIdentity {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_TECH_IDENTITY, authorId: createAuthorId() };
  }

  const value = raw as Partial<TechIdentity>;
  const authorId =
    typeof value.authorId === 'string' && value.authorId.trim()
      ? value.authorId.trim()
      : createAuthorId();
  const authorName =
    typeof value.authorName === 'string' && value.authorName.trim()
      ? value.authorName.trim()
      : DEFAULT_TECH_IDENTITY.authorName;

  return { authorId, authorName };
}

export async function loadTechIdentity(): Promise<TechIdentity> {
  const raw = await AsyncStorage.getItem(TECH_IDENTITY_KEY);
  if (!raw) {
    const created = {
      authorId: createAuthorId(),
      authorName: DEFAULT_DISPLAY_NAME,
    };
    await AsyncStorage.setItem(TECH_IDENTITY_KEY, JSON.stringify(created));
    return created;
  }

  try {
    const identity = normalizeIdentity(JSON.parse(raw) as unknown);
    await AsyncStorage.setItem(TECH_IDENTITY_KEY, JSON.stringify(identity));
    return identity;
  } catch {
    const created = {
      authorId: createAuthorId(),
      authorName: DEFAULT_DISPLAY_NAME,
    };
    await AsyncStorage.setItem(TECH_IDENTITY_KEY, JSON.stringify(created));
    return created;
  }
}

export async function saveTechDisplayName(authorName: string): Promise<TechIdentity> {
  const current = await loadTechIdentity();
  const next: TechIdentity = {
    ...current,
    authorName: authorName.trim() || DEFAULT_DISPLAY_NAME,
  };
  await AsyncStorage.setItem(TECH_IDENTITY_KEY, JSON.stringify(next));
  return next;
}

export async function saveTechIdentity(raw: unknown): Promise<TechIdentity> {
  const identity = normalizeIdentity(raw);
  await AsyncStorage.setItem(TECH_IDENTITY_KEY, JSON.stringify(identity));
  return identity;
}
