import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where 
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserAvatar, AvatarMeasurements } from '../types';

export const SKIN_TONE_PALETTE = [
  { id: 'porcelana', name: 'Porcelana Claro', hex: '#FAD8C3' },
  { id: 'claro', name: 'Marfil Natural', hex: '#F1C27D' },
  { id: 'calido', name: 'Trigueño Cálido', hex: '#E0AC69' },
  { id: 'canela', name: 'Canela / Almendra', hex: '#C68642' },
  { id: 'bronce', name: 'Bronce Suave', hex: '#AE683A' },
  { id: 'moreno', name: 'Moreno Cálido', hex: '#8D5524' },
  { id: 'ebano', name: 'Ébano Profundo', hex: '#4A2A18' }
];

export const HAIR_COLOR_PALETTE = [
  { id: 'negro', name: 'Negro Azabache', hex: '#1C1917' },
  { id: 'castano_oscuro', name: 'Castaño Oscuro', hex: '#3B2219' },
  { id: 'castano_medio', name: 'Castaño Medio', hex: '#5A3825' },
  { id: 'chocolate', name: 'Chocolate Cálido', hex: '#78350F' },
  { id: 'rubio_oscuro', name: 'Rubio Caramelo', hex: '#A16207' },
  { id: 'rubio_dorado', name: 'Rubio Dorado', hex: '#D97706' },
  { id: 'cobrizo', name: 'Cobrizo / Caoba', hex: '#9A3412' },
  { id: 'plata', name: 'Gris Perla / Plata', hex: '#9CA3AF' }
];

/** MIRIZ B47: cada cuenta puede guardar como máximo 3 avatares. */
export const MAX_USER_AVATARS = 3;

export async function getUserAvatars(userId: string): Promise<UserAvatar[]> {
  try {
    const avatarsRef = collection(db, 'avatars');
    const q = query(avatarsRef, where('userId', '==', userId));
    const snapshot = await getDocs(q);

    const avatars: UserAvatar[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      avatars.push({
        id: docSnap.id,
        userId: data.userId,
        name: data.name || 'Mi Avatar',
        isDefault: Boolean(data.isDefault),
        skinTone: data.skinTone || '#E0AC69',
        hairColor: data.hairColor || '#3B2219',
        hairStyle: data.hairStyle || 'base',
        modelReference: data.modelReference || 'model.glb',
        visorSnapshot: typeof data.visorSnapshot === 'string' ? data.visorSnapshot : undefined,
        createdAt: data.createdAt || new Date().toISOString()
      });
    });

    // Sort: default avatar first, then newest
    avatars.sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return avatars;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `avatars`);
    return [];
  }
}

/**
 * MIRIZ M1.1 · Legado (solo lectura). Las pantallas ya no lo usan: las medidas de la clienta se leen con
 * useMyMeasurements desde avatarMeasurements/{uid}. Ya NO rellena con 162/88/68/96: devuelve solo lo guardado.
 */
export async function getAvatarMeasurements(avatarId: string): Promise<Partial<AvatarMeasurements> | null> {
  try {
    const docRef = doc(db, 'avatarMeasurements', avatarId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    const out: Partial<AvatarMeasurements> = {};
    for (const k of ['heightCm', 'bustCm', 'waistCm', 'hipCm', 'shoulderCm', 'armLengthCm'] as const) {
      const n = Number(data[k]);
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    if (typeof data.preferredSize === 'string' && data.preferredSize) out.preferredSize = data.preferredSize as AvatarMeasurements['preferredSize'];
    return out;
  } catch (error) {
    console.warn(`Could not load measurements for avatar ${avatarId}`, error);
    return null;
  }
}

// MIRIZ M1.1: guarda SOLO la apariencia del avatar. Las medidas personales se guardan aparte, en
// avatarMeasurements/{uid} (measurementsService), y ya no se escriben en avatarMeasurements/{avatar_…}.
export async function saveUserAvatar(avatar: UserAvatar): Promise<void> {
  try {
    const avatarRef = doc(db, 'avatars', avatar.id);
    const nowIso = new Date().toISOString();

    // If marked as default, unset other avatars for this user
    if (avatar.isDefault) {
      try {
        const userAvatars = await getUserAvatars(avatar.userId);
        for (const existing of userAvatars) {
          if (existing.id !== avatar.id && existing.isDefault) {
            await updateDoc(doc(db, 'avatars', existing.id), {
              isDefault: false,
              updatedAt: nowIso
            });
          }
        }
      } catch (e) {
        console.warn('Notice while updating other default avatars:', e);
      }
    }

    await setDoc(avatarRef, {
      avatarId: avatar.id,
      userId: avatar.userId,
      name: avatar.name.trim() || 'Mi Avatar 3D',
      isDefault: Boolean(avatar.isDefault),
      modelReference: avatar.modelReference || 'model.glb',
      skinTone: avatar.skinTone,
      hairColor: avatar.hairColor,
      hairStyle: avatar.hairStyle || 'base',
      ...(avatar.visorSnapshot ? { visorSnapshot: avatar.visorSnapshot } : {}),
      createdAt: avatar.createdAt || nowIso,
      updatedAt: nowIso
    }, { merge: true });

  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `avatars/${avatar.id}`);
  }
}

export async function deleteUserAvatar(avatarId: string, userId: string): Promise<void> {
  try {
    const avatarRef = doc(db, 'avatars', avatarId);
    await deleteDoc(avatarRef);
    // MIRIZ M1.1: eliminar un avatar NO borra medidas. Las personales están en avatarMeasurements/{uid}
    // y los registros antiguos avatar_… se conservan hasta que el equipo autorice una limpieza.
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `avatars/${avatarId}`);
  }
}

export async function setAvatarAsDefault(avatarId: string, userId: string): Promise<void> {
  try {
    const avatars = await getUserAvatars(userId);
    const nowIso = new Date().toISOString();
    for (const a of avatars) {
      const ref = doc(db, 'avatars', a.id);
      await updateDoc(ref, {
        isDefault: a.id === avatarId,
        updatedAt: nowIso
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `avatars/${avatarId}`);
  }
}

/**
 * MIRIZ B47 · guarda el avatar del Probador 3D v2 en el perfil (colección avatars, mismo documento que usa «Mis avatares»).
 * - Máximo 3 por cuenta: con 3 guardados hay que indicar cuál se reemplaza (replaceId); si no, lanza AVATAR_LIMIT.
 * - Reemplazar conserva el id, el nombre y si es el principal; solo cambia la apariencia.
 */
export async function saveVisorAvatar(
  userId: string,
  snapshot: { skinHex?: string; hairHex?: string; [k: string]: unknown },
  opts: { replaceId?: string } = {}
): Promise<UserAvatar> {
  const existing = await getUserAvatars(userId);
  const nowIso = new Date().toISOString();
  const json = JSON.stringify(snapshot);
  if (json.length > 20000) throw new Error('AVATAR_TOO_BIG');
  const replace = opts.replaceId ? existing.find((a) => a.id === opts.replaceId) : undefined;
  if (opts.replaceId && !replace) throw new Error('AVATAR_NOT_FOUND');
  if (!replace && existing.length >= MAX_USER_AVATARS) throw new Error('AVATAR_LIMIT');
  const avatar: UserAvatar = replace
    ? { ...replace, skinTone: snapshot.skinHex || replace.skinTone, hairColor: snapshot.hairHex || replace.hairColor, visorSnapshot: json }
    : {
        id: `avatar_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        userId,
        name: `Mi avatar ${existing.length + 1}`,
        isDefault: !existing.some((a) => a.isDefault),
        skinTone: snapshot.skinHex || '#E0AC69',
        hairColor: snapshot.hairHex || '#3B2219',
        hairStyle: 'base',
        modelReference: 'probador-v2',
        visorSnapshot: json,
        createdAt: nowIso
      };
  await saveUserAvatar(avatar);
  return avatar;
}

/** Apariencia (snapshot del visor) del avatar principal de la cuenta, o del primero que tenga una. */
export function pickVisorSnapshot(list: UserAvatar[]): { id: string; snapshot: unknown } | null {
  const a = list.find((x) => x.isDefault && x.visorSnapshot) || list.find((x) => x.visorSnapshot);
  if (!a?.visorSnapshot) return null;
  try { return { id: a.id, snapshot: JSON.parse(a.visorSnapshot) }; } catch { return null; }
}
